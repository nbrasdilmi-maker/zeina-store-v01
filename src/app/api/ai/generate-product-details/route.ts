import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/security";
import {
  assertSafeRemoteUrl,
  fetchPinnedUrl,
  UrlGuardError,
  MAX_IMAGE_BYTES,
  IMAGE_FETCH_TIMEOUT_MS,
  MAX_REDIRECTS,
} from "@/lib/url-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GEMINI_TIMEOUT_MS = 30_000;
const MAX_GEMINI_RESPONSE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)$/;

function extractJsonFromText(text: string): any {
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) return JSON.parse(jsonMatch[0]);
    return null;
  } catch (e) {
    console.error("فشل استخراج JSON:", e);
    return null;
  }
}

/** Read a response body while enforcing a hard byte ceiling. */
async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<Buffer> {
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new UrlGuardError("حجم المحتوى يتجاوز الحد المسموح", 413);
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* already released */
    }
  }

  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

/**
 * SEC-080 — fetch a remote image with: https-only, private-IP blocking,
 * redirect re-validation (max 3 hops), 10s timeout, 5MB cap and content-type
 * check.
 */
async function fetchImageSafely(
  rawUrl: string,
): Promise<{ buffer: Buffer; mimeType: string }> {
  let current = rawUrl;
  const signal = AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const target = await assertSafeRemoteUrl(current);

    // AUD-1A-06: الاتصال مثبّت على العنوان الذي تحقّقنا منه (لا resolution ثانية).
    const response = await fetchPinnedUrl(target, { signal });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) {
        throw new UrlGuardError("تحويل الصورة غير صالح");
      }
      current = new URL(location, target.url).toString();
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new UrlGuardError("فشل تحميل الصورة من الرابط", 400);
    }

    const mimeType = (response.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_IMAGE_TYPES.test(mimeType)) {
      await response.body?.cancel().catch(() => undefined);
      throw new UrlGuardError("نوع الملف ليس صورة مسموحة", 415);
    }

    const declaredLength = Number(response.headers.get("content-length") || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      throw new UrlGuardError("حجم الصورة يتجاوز 5MB", 413);
    }

    const buffer = await readCapped(response, MAX_IMAGE_BYTES);
    if (buffer.length === 0) {
      throw new UrlGuardError("الصورة فارغة", 400);
    }

    return { buffer, mimeType };
  }

  throw new UrlGuardError("عدد تحويلات الصورة كبير", 400);
}

export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    // SEC-081: bounded usage per identity (protects the Gemini quota).
    const rateLimit = await checkRateLimit(
      `ai_product_details_${user.id}`,
      10,
      60_000,
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "تم تجاوز حد الطلبات، حاول بعد قليل" },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => null);
    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";
    const categoryNameAr =
      typeof body?.categoryNameAr === "string"
        ? body.categoryNameAr.slice(0, 100)
        : "";

    if (!imageUrl)
      return NextResponse.json({ error: "رابط الصورة مطلوب" }, { status: 400 });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey)
      return NextResponse.json(
        { error: "مفتاح Gemini غير موجود" },
        { status: 500 },
      );

    // 4. بناء prompt دقيق
    const prompt = `
أنت مساعد خبير في التجارة الإلكترونية. سأعطيك صورة منتج وتصنيفه (${categoryNameAr || "عام"}).
قم بتحليل الصورة وأعد لي البيانات التالية بصيغة JSON فقط (بدون أي نص إضافي):

{
  "nameAr": "اسم المنتج بالعربية (مختصر وجذاب)",
  "nameEn": "اسم المنتج بالإنجليزية (دقيق)",
  "descriptionAr": "وصف عربي تسويقي جميل (3-4 أسطر) يبرز الميزات والاستخدام",
  "descriptionEn": "وصف إنجليزي مقابل (3-4 أسطر)",
  "featuresAr": "المميزات الرئيسية (نقاط مختصرة بالعربية، 3-5 نقاط)",
  "usageAr": "طريقة الاستخدام (بالعربية، إن وجدت)",
  "priceEstimate": "سعر تقديري مقترح بالريال اليمني (رقم فقط، اختياري)"
}

ملاحظات:
- إذا كان المنتج عطرًا، اذكر العائلة العطرية والمكونات البارزة في الوصف والمميزات.
- إذا كان ساعة أو إكسسوار، اذكر الخامة والتصميم.
- أبدع في الوصف العربي ليكون فخمًا وجذابًا.
- السعر التقديري يكون رقمًا صحيحًا بدون عملة.

الرد يجب أن يكون JSON فقط. لا تكتب أي شيء آخر.
`;

    // 5. تحميل الصورة عبر حارس SSRF ثم استدعاء Gemini
    const { buffer, mimeType } = await fetchImageSafely(imageUrl);
    const base64Data = buffer.toString("base64");

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    const geminiBody = {
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
    };

    const geminiResponse = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(geminiBody),
      cache: "no-store",
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text().catch(() => "");
      console.error("Gemini error:", errorText.slice(0, 500));
      return NextResponse.json(
        { error: "فشل الاتصال بـ Gemini" },
        { status: 502 },
      );
    }

    const geminiRaw = await readCapped(
      geminiResponse,
      MAX_GEMINI_RESPONSE_BYTES,
    );
    let geminiData: any;
    try {
      geminiData = JSON.parse(geminiRaw.toString("utf8"));
    } catch {
      return NextResponse.json(
        { error: "رد غير صالح من Gemini" },
        { status: 502 },
      );
    }

    const generatedText =
      geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!generatedText)
      return NextResponse.json(
        { error: "لم يتمكن الذكاء الاصطناعي من تحليل الصورة" },
        { status: 500 },
      );

    const productData = extractJsonFromText(generatedText);
    if (!productData)
      return NextResponse.json(
        { error: "فشل في قراءة بيانات المنتج من الرد" },
        { status: 500 },
      );

    return NextResponse.json({
      success: true,
      data: {
        nameAr: productData.nameAr || "",
        nameEn: productData.nameEn || "",
        descriptionAr: productData.descriptionAr || "",
        descriptionEn: productData.descriptionEn || "",
        featuresAr: productData.featuresAr || "",
        usageAr: productData.usageAr || "",
        priceEstimate: productData.priceEstimate || null,
      },
    });
  } catch (error) {
    if (error instanceof UrlGuardError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      return NextResponse.json(
        { error: "انتهت مهلة الطلب" },
        { status: 504 },
      );
    }
    console.error("AI generate error:", error);
    return NextResponse.json({ error: "حدث خطأ غير متوقع" }, { status: 500 });
  }
}
