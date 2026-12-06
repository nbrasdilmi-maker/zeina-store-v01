import { unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";

const MEDIA_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

export interface MediaCleanupResult {
  deleted: string[];
  skipped: string[];
  failed: string[];
}

/** استخراج روابط الوسائط الداخلية من حقل قد يكون رابطاً أو JSON لصور متعددة. */
function extractUrls(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.match(/\/uploads\/[^\s"'\\]+/g) || [];
}

/** مسار مطلق داخل مجلد الوسائط فقط — يمنع حذف أي ملف خارجه. */
function toAbsolute(url: string): string | null {
  if (!url.startsWith("/uploads/")) return null;
  const relative = url.slice("/uploads/".length).split("?")[0];
  if (!relative || relative.includes("..")) return null;
  const root = path.resolve(MEDIA_ROOT);
  const absolute = path.resolve(path.join(root, relative));
  return absolute.startsWith(root + path.sep) ? absolute : null;
}

/** هل الرابط ما زال مستخدماً في كيان آخر بعد حذف السجل؟ */
async function isStillUsed(url: string): Promise<boolean> {
  const [products, categories, brands, ads, bundles, banners, bannerImages] =
    await Promise.all([
      db.product.count({
        where: { OR: [{ mainImage: url }, { images: { contains: url } }] },
      }),
      db.category.count({ where: { image: url } }),
      db.brand.count({ where: { logo: url } }),
      db.advertisement.count({
        where: { OR: [{ image: url }, { images: { contains: url } }] },
      }),
      db.bundleOffer.count({ where: { image: url } }),
      db.heroBanner.count({ where: { image: url } }),
      db.bannerImage.count({ where: { url } }),
    ]);
  return (
    products + categories + brands + ads + bundles + banners + bannerImages > 0
  );
}

/**
 * حذف آمن لملفات الوسائط المرتبطة بسجل تم حذفه مسبقاً.
 * - لا يحذف ملفاً ما زال مستخدماً في كيان آخر.
 * - لا يرمي استثناءات: فشل ملف لا يُفشل حذف السجل الأصلي.
 */
export async function deleteUnusedMedia(
  values: Array<string | null | undefined>,
): Promise<MediaCleanupResult> {
  const result: MediaCleanupResult = { deleted: [], skipped: [], failed: [] };
  const urls = [...new Set(values.flatMap(extractUrls).filter(Boolean))];

  for (const url of urls) {
    try {
      const absolute = toAbsolute(url);
      if (!absolute || (await isStillUsed(url))) {
        result.skipped.push(url);
        continue;
      }
      try {
        await unlink(absolute);
      } catch (error: any) {
        if (error?.code !== "ENOENT") throw error;
      }
      await db.mediaAsset.deleteMany({ where: { url } });
      result.deleted.push(url);
    } catch (error) {
      console.error("[media-deletion] تعذّر حذف ملف:", url, error);
      result.failed.push(url);
    }
  }
  return result;
}
