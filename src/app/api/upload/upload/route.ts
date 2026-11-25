import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { verifyAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveMediaAsset } from "@/lib/media-storage";
import { checkRateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** المجلد الدائم للوسائط داخل الحاوية (volume) */
const UPLOAD_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
];

const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8MB
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60MB

// SEC-GUIDE 3: فحص magic bytes — file.type من العميل قابل للتزوير.
const EXT_BY_MIME: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "image/avif": ["avif"],
  "video/mp4": ["mp4", "m4v"],
  "video/webm": ["webm"],
  "video/quicktime": ["mov"],
};

function magicMatches(mime: string, b: Buffer): boolean {
  const ascii = (s: number, e: number) => b.toString("ascii", s, e);
  switch (mime) {
    case "image/jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png": return b[0] === 0x89 && ascii(1, 4) === "PNG";
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/gif": return ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a";
    case "image/avif": return ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12));
    case "video/mp4": return ascii(4, 8) === "ftyp" && ascii(8, 12) !== "qt  ";
    case "video/webm": return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case "video/quicktime": return ascii(4, 8) === "ftyp" && ascii(8, 12) === "qt  ";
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
    // العميل: يُقصر المجلد على إثباتات الدفع فقط
    const folderPath = isCustomer
      ? `/Payment_Proofs/User_${user.id}`
      : requestedFolder;

    if (!file) {
      return NextResponse.json({ error: "لم يتم إرفاق ملف" }, { status: 400 });
    }

    const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          error:
            "نوع الملف غير مدعوم. المسموح: صور (JPG/PNG/WEBP/GIF/AVIF) أو فيديو (MP4/WEBM/MOV)",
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
            isImage ? "8" : "60"
          } ميجابايت)`,
        },
        { status: 400 },
      );
    }

    const relativeDir = folderPath.startsWith("/") ? folderPath : `/${folderPath}`;
    const targetDir = path.join(UPLOAD_ROOT, relativeDir.replace(/^\/+/, ""));
    await mkdir(targetDir, { recursive: true });

    const fileName = safeFileName(file.name || "file");
    const absolutePath = path.join(targetDir, fileName);
    const buffer = Buffer.from(await file.arrayBuffer());

    // SEC-GUIDE 3: المحتوى يجب أن يطابق MIME المعلن والامتداد الآمن.
    const ext = path.extname(file.name || "").toLowerCase().replace(".", "");
    if (!EXT_BY_MIME[file.type]?.includes(ext) || !magicMatches(file.type, buffer)) {
      return NextResponse.json(
        { error: "محتوى الملف لا يطابق نوعه أو امتداده" },
        { status: 400 },
      );
    }
    await writeFile(absolutePath, buffer);

    const publicPath = `/uploads${relativeDir}/${fileName}`;

    // تسجيل الأصل في قاعدة البيانات (لإدارة التخزين لاحقاً)
    let assetId: string | null = null;
    try {
      const asset = await saveMediaAsset({
        url: publicPath,
        absolutePath,
        name: file.name,
        mimeType: file.type,
        size: file.size,
        kind: isImage ? "IMAGE" : "VIDEO",
        folder: relativeDir,
        uploadedById: user.id,
      });
      assetId = asset?.id ?? null;
    } catch (error) {
      console.error("تعذر تسجيل الأصل في قاعدة البيانات:", error);
    }

    return NextResponse.json({
      success: true,
      url: publicPath,
      pathname: publicPath,
      size: file.size,
      mimeType: file.type,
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
