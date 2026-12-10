import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir, statfs } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { verifyAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveMediaAsset } from "@/lib/media-storage";
import { checkRateLimit } from "@/lib/security";
import sharp from "sharp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** المجلد الدائم للوسائط داخل الحاوية (volume) */
const UPLOAD_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
];

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50MB

// SEC-GUIDE 3: فحص magic bytes — file.type من العميل قابل للتزوير.
const EXT_BY_MIME: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "video/mp4": ["mp4", "m4v"],
  "video/webm": ["webm"],
};

function magicMatches(mime: string, b: Buffer): boolean {
  const ascii = (s: number, e: number) => b.toString("ascii", s, e);
  switch (mime) {
    case "image/jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png": return b[0] === 0x89 && ascii(1, 4) === "PNG";
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "video/mp4": return ascii(4, 8) === "ftyp" && ascii(8, 12) !== "qt  ";
    case "video/webm": return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    default: return false;
  }
}

function safeSegment(input: string): string {
  return (
    input
      .replace(/^\/+/, "")
      .replace(/[^a-zA-Z0-9/_-]/g, "")
      .replace(/\/+/g, "/")
      .slice(0, 120) || "general"
  );
}

function safeFileName(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const ext = path.extname(clean).toLowerCase();
  const base = path.basename(clean, ext).slice(0, 60) || "file";
  return `${base}-${randomUUID().slice(0, 8)}${ext}`;
}

/**
 * POST /api/upload/upload
 * رفع الصور والفيديوهات إلى التخزين الداخلي (قرص السيرفر) — بلا خدمات خارجية.
 * يتطلب مستخدماً مسجّلاً بصلاحية (ADMIN / AGENT / MERCHANT).
 */
export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: "يجب تسجيل الدخول لرفع الملفات" },
        { status: 401 },
      );
    }

    const allowedRoles = ["ADMIN", "AGENT", "MERCHANT", "CUSTOMER"];
    if (!allowedRoles.includes(user.role)) {
      return NextResponse.json(
        { error: "ليس لديك صلاحية لرفع الملفات" },
        { status: 403 },
      );
    }

    // ZS-21: التاجر غير المعتمد لا يرفع شيئاً
    if (user.role === "MERCHANT") {
      const merchant = await db.merchant.findUnique({
        where: { userId: user.id },
        select: { isApproved: true },
      });
      if (!merchant?.isApproved) {
        return NextResponse.json(
          { error: "حساب التاجر غير معتمد بعد" },
          { status: 403 },
        );
      }
    }

    // SEC-GUIDE 3: حد رفع لكل الأدوار (منع استنزاف المساحة/DoS).
    const isCustomer = user.role === "CUSTOMER";
    const limit = await checkRateLimit(
      `upload_${user.role}_${user.id}`,
      isCustomer ? 10 : 60,
      3600,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "تم تجاوز عدد محاولات الرفع المسموحة" },
        { status: 429 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const requestedFolder = safeSegment(
      (formData.get("folderPath") as string | null) || "/products/general",
    );
    const productId = (formData.get("productId") as string | null) || undefined;
    const categoryId = (formData.get("categoryId") as string | null) || undefined;
    // العميل: يُقصر المجلد على إثباتات الدفع فقط
    const folderPath = isCustomer
      ? `/Payment_Proofs/User_${user.id}`
      : requestedFolder;

    // ZS-21: مجلد التاجر مقصور على منتجاته
    if (user.role === "MERCHANT" && !folderPath.startsWith("/products/")) {
      return NextResponse.json(
        { error: "مجلد الرفع للتاجر مقصور على منتجاته" },
        { status: 403 },
      );
    }

    if (!file) {
      return NextResponse.json({ error: "لم يتم إرفاق ملف" }, { status: 400 });
    }

    const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          error:
            "نوع الملف غير مدعوم. المسموح: صور (JPG/PNG/WEBP) أو فيديو (MP4/WEBM)",
        },
        { status: 400 },
      );
    }

    // العميل: صور فقط (إثبات التحويل) وبحد 5 ميجابايت
    if (isCustomer && !isImage) {
      return NextResponse.json(
        { error: "يُسمح للعميل برفع صورة إثبات فقط" },
        { status: 400 },
      );
    }

    const maxBytes = isCustomer
      ? 5 * 1024 * 1024
      : isImage
        ? MAX_IMAGE_BYTES
        : MAX_VIDEO_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: `حجم الملف كبير جداً (الحد الأقصى ${
            isImage ? "5" : "50"
          } ميجابايت)`,
        },
        { status: 400 },
      );
    }

    const relativeDir = folderPath.startsWith("/") ? folderPath : `/${folderPath}`;
    const targetDir = path.join(UPLOAD_ROOT, relativeDir.replace(/^\/+/, ""));
    await mkdir(targetDir, { recursive: true });

    // ZS-12: حماية القرص — رفض الرفع قبل الامتلاء (يحمي قاعدة البيانات من التوقف)
    const fsInfo = await statfs(targetDir).catch(() => null);
    if (fsInfo) {
      const freeGB = (Number(fsInfo.bavail) * Number(fsInfo.bsize)) / 1024 ** 3;
      if (freeGB < 5) {
        return NextResponse.json(
          { error: "مساحة التخزين شبه ممتلئة، تواصل مع الإدارة" },
          { status: 507 },
        );
      }
    }

    const fileName = safeFileName(file.name || "file");
    const buffer = Buffer.from(await file.arrayBuffer());

    // SEC-GUIDE 3: المحتوى يجب أن يطابق MIME المعلن والامتداد الآمن.
    const ext = path.extname(file.name || "").toLowerCase().replace(".", "");
    if (!EXT_BY_MIME[file.type]?.includes(ext) || !magicMatches(file.type, buffer)) {
      return NextResponse.json(
        { error: "محتوى الملف لا يطابق نوعه أو امتداده" },
        { status: 400 },
      );
    }

    // H4 + ZS-16: تصغير احترافي وضغط WebP عند الرفع — للصور الجديدة فقط
    // (الصور القديمة لا تُعاد معالجتها). الحد الأقصى حسب نوع المحتوى:
    // منتجات/أقسام/عام: 1600px (واضحة على البطاقات بشاشات Retina وأصغر بكثير
    // على شبكات الجوال) · بنرات/إعلانات/هيرو: 1920px · إثباتات الدفع: بلا
    // تصغير إطلاقاً (أدلة مالية يجب أن تبقى مقروءة) وبجودة أعلى.
    // بلا تكبير للصور الصغيرة (withoutEnlargement) ومع رجوع آمن للأصل عند
    // أي فشل. الفيديو لا يُحوَّل.
    const isPaymentProof = folderPath.startsWith("/Payment_Proofs/");
    const isLargeSurface =
      folderPath.startsWith("/banners") ||
      folderPath.startsWith("/advertisements") ||
      folderPath.includes("hero");
    const maxDimension = isPaymentProof ? undefined : isLargeSurface ? 1920 : 1600;
    const webpQuality = isPaymentProof ? 90 : 82;
    let storedBuffer: Buffer = buffer;
    let storedMime: string = file.type;
    let storedFileName: string = fileName;
    if (isImage) {
      try {
        let pipeline = sharp(buffer, { limitInputPixels: 40_000_000, animated: true }).rotate();
        if (maxDimension) {
          pipeline = pipeline.resize({
            width: maxDimension,
            height: maxDimension,
            fit: "inside",
            withoutEnlargement: true,
          });
        }
        const converted = await pipeline.webp({ quality: webpQuality }).toBuffer();
        storedBuffer = converted;
        storedMime = "image/webp";
        storedFileName = /\.webp$/i.test(fileName)
          ? fileName
          : `${fileName.replace(/\.[^.]+$/, "")}.webp`;
      } catch (error) {
        console.warn("تعذر تحويل الصورة إلى WebP — سيُحفظ الأصل:", (error as Error)?.message || error);
      }
    }

    const absolutePath = path.join(targetDir, storedFileName);
    await writeFile(absolutePath, storedBuffer);

    const publicPath = `/uploads${relativeDir}/${storedFileName}`;

    // تسجيل الأصل في قاعدة البيانات (لإدارة التخزين لاحقاً)
    let assetId: string | null = null;
    try {
      const asset = await saveMediaAsset({
        url: publicPath,
        absolutePath,
        name: file.name,
        mimeType: storedMime,
        size: storedBuffer.length,
        kind: isImage ? "IMAGE" : "VIDEO",
        folder: relativeDir,
        uploadedById: user.id,
        productId: isCustomer ? undefined : productId,
        categoryId: isCustomer ? undefined : categoryId,
      });
      assetId = asset?.id ?? null;
    } catch (error) {
      console.error("تعذر تسجيل الأصل في قاعدة البيانات:", error);
    }

    return NextResponse.json({
      success: true,
      url: publicPath,
      pathname: publicPath,
      size: storedBuffer.length,
      mimeType: storedMime,
      kind: isImage ? "image" : "video",
      assetId,
    });
  } catch (error) {
    console.error("خطأ في رفع الملف:", error);
    return NextResponse.json(
      { error: "تعذر رفع الملف" },
      { status: 500 },
    );
  }
}
