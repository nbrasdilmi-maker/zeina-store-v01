/**
 * ZS-23 — روابط المنتجات الودية (slugs).
 * - يُولّد الـslug عند إنشاء المنتج من اسمه الإنجليزي (أو العربي كبديل) مرة واحدة
 *   ولا يتغير بعدها حتى مع إعادة التسمية (روابط ثابتة لا تنكسر).
 * - الرابط بالمعرّف القديم يبقى يعمل: صفحة المنتج تحوّله دائماً إلى الـslug.
 */
import { db } from "@/lib/db";

function toLatinSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

export function slugifyProductName(nameEn?: string | null, nameAr?: string | null): string {
  const fromEn = nameEn ? toLatinSlug(nameEn) : "";
  if (fromEn) return fromEn;
  const fromAr = nameAr ? toLatinSlug(nameAr) : "";
  if (fromAr) return fromAr;
  return `product-${Date.now().toString(36)}`;
}

/** slug فريد عبر فحص مرشح واحد في DB (نفس نمط uniqueSlug للأقسام). */
export async function uniqueProductSlug(
  nameEn?: string | null,
  nameAr?: string | null,
): Promise<string> {
  const base = slugifyProductName(nameEn, nameAr);
  let candidate = base;
  let counter = 2;
  while (
    await db.product.findFirst({
      where: { slug: candidate },
      select: { id: true },
    })
  ) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

/** المسار العام للمنتج: بالـslug إن وُجد وإلا بالمعرّف (توافق خلفي). */
export function productPath(product: { id: string; slug?: string | null }): string {
  return `/products/${product.slug || product.id}`;
}
