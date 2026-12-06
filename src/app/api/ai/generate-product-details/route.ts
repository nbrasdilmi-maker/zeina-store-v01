import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { verifyAuth } from "@/lib/auth";
import { requirePermission } from "@/lib/admin-api";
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

const GEMINI_TIMEOUT_MS = 60_000;
const MAX_GEMINI_RESPONSE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)$/;

/** مجلد الرفع الدائم — نفس مصدر مسار الرفع حتى تعمل الصور المحلية في البيئتين. */
const MEDIA_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

/** بحث الويب (Grounding) معطّل افتراضياً بقرار صاحب المشروع — فعّله فقط بـ AI_WEB_SEARCH=true. */
const WEB_SEARCH_ENABLED = process.env.AI_WEB_SEARCH === "true";

const LOCAL_MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function localMagicMatches(mimeType: string, b: Buffer): boolean {
  const ascii = (s: number, e: number) => b.toString("ascii", s, e);
  switch (mimeType) {
    case "image/jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png": return b[0] === 0x89 && ascii(1, 4) === "PNG";
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/gif": return ascii(0, 4) === "GIF8";
    default: return false;
  }
}

/**
 * الخطوة ١.١: صورة مرفوعة محلياً (/uploads/...) تُقرأ من القرص مباشرة —
 * لا جلب شبكي ولا خطر SSRF. الاحتواء صارم: أي مسار خارج MEDIA_ROOT يُرفض.
 */
async function loadLocalUploadImage(
  rawUrl: string,
): Promise<{ buffer: Buffer; mimeType: string }> {
  let relative: string;
  try {
    relative = decodeURIComponent(rawUrl.slice("/uploads/".length).split("?")[0]);
  } catch {
    throw new UrlGuardError("مسار الصورة غير صالح", 400);
  }
  if (
    !relative ||
    relative.includes("..") ||
    relative.includes("\\") ||
    path.isAbsolute(relative)
  ) {
    throw new UrlGuardError("مسار الصورة غير صالح", 400);
  }

  const root = path.resolve(MEDIA_ROOT);
  const absolute = path.resolve(path.join(root, relative));
  if (!absolute.startsWith(root + path.sep)) {
    throw new UrlGuardError("مسار الصورة غير صالح", 400);
  }

  const mimeType = LOCAL_MIME_BY_EXT[path.extname(absolute).toLowerCase()];
  if (!mimeType || !ALLOWED_IMAGE_TYPES.test(mimeType)) {
    throw new UrlGuardError("نوع الملف ليس صورة مسموحة", 415);
  }

  let buffer: Buffer;
  try {
    buffer = await readFile(absolute);
  } catch {
    throw new UrlGuardError("الصورة المحلية غير موجودة", 404);
  }
  if (buffer.length === 0) throw new UrlGuardError("الصورة فارغة", 400);
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new UrlGuardError("حجم الصورة يتجاوز 5MB", 413);
  }
  if (!localMagicMatches(mimeType, buffer)) {
    throw new UrlGuardError("محتوى الملف لا يطابق امتداده", 400);
  }
  return { buffer, mimeType };
}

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

    // الخطوة ١.٢: أدمن ضمناً، وغيره بصلاحية الكتالوج الحالية فقط.
    const permGuard = await requirePermission(request, "catalog.products.create");
    if (!permGuard.ok) return permGuard.response;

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
  "ingredientsAr": "المكونات الظاهرة أو المعروفة من الصورة/المنتج (بالعربية، إن وجدت)"
}

ملاحظات:
- إذا كان المنتج عطرًا، اذكر العائلة العطرية والمكونات البارزة في الوصف والمميزات.
- إذا كان ساعة أو إكسسوار، اذكر الخامة والتصميم.
- أبدع في الوصف العربي ليكون فخمًا وجذابًا.
- لا تخترع سعراً ولا أي رقم — السعر يحدده المسؤول يدوياً فقط.
- إن توفر بحث الويب لديك، تحقق من مواصفات المنتج الحقيقية (الماركة/النوع) قبل الوصف، ولا تنسب للمنتج ما لست متأكداً منه.

الرد يجب أن يكون JSON فقط. لا تكتب أي شيء آخر.
`;

    // 5. الصورة: محلية من القرص أو خارجية عبر حارس SSRF — ثم استدعاء Gemini
    const { buffer, mimeType } = imageUrl.startsWith("/uploads/")
      ? await loadLocalUploadImage(imageUrl)
      : await fetchImageSafely(imageUrl);
    const base64Data = buffer.toString("base64");

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    // الخطوة ٢.١: بحث ويب حقيقي عبر أداة google_search (قابل للإيقاف بـAI_WEB_SEARCH=false).
    const baseGeminiBody = {
      contents: [
        {
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
    };
    const geminiBody = WEB_SEARCH_ENABLED
      ? { ...baseGeminiBody, tools: [{ google_search: {} }] }
      : baseGeminiBody;

    const callGemini = (body: typeof geminiBody) =>
      fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });

    let geminiResponse;
    try {
      geminiResponse = await callGemini(geminiBody);
    } catch (error) {
      // انتهاء مهلة طلب البحث لا يُفشل الزر أيضاً: جرّب البصري وحده مرة واحدة.
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      if (!isTimeout || !WEB_SEARCH_ENABLED) throw error;
      console.warn("[AI] search request timed out — retrying vision-only");
      geminiResponse = await callGemini(baseGeminiBody);
    }

    // الخطوة ٢.٢: رفض الخدمة لطلب البحث (حصة/فوترة/أداة) لا يُفشل الزر —
    // يُعاد الطلب مرة واحدة بالتحليل البصري وحده.
    if (!geminiResponse.ok && WEB_SEARCH_ENABLED) {
      await geminiResponse.text().catch(() => "");
      console.warn(
        `[AI] web-search request rejected (status=${geminiResponse.status}) — retrying vision-only`,
      );
      geminiResponse = await callGemini(baseGeminiBody);
    }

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

    // مصادر الويب المسترجعة (إن فُعّل البحث) — للمراجعة البشرية في الواجهة.
    const groundingChunks =
      geminiData?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const seenUris = new Set<string>();
    const sources = (Array.isArray(groundingChunks) ? groundingChunks : [])
      .map((chunk: any) => chunk?.web)
      .filter((web: any) => web?.uri)
      .filter((web: any) => {
        if (seenUris.has(web.uri)) return false;
        seenUris.add(web.uri);
        return true;
      })
      .slice(0, 8)
      .map((web: any) => ({ title: String(web.title || web.uri), uri: String(web.uri) }));

    return NextResponse.json({
      success: true,
      data: {
        nameAr: productData.nameAr || "",
        nameEn: productData.nameEn || "",
        descriptionAr: productData.descriptionAr || "",
        descriptionEn: productData.descriptionEn || "",
        featuresAr: productData.featuresAr || "",
        usageAr: productData.usageAr || "",
        ingredientsAr: productData.ingredientsAr || "",
        sources,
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
