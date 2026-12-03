/**
 * زينة ستور — شجرة الأقسام (L2)
 * استعلام واحد بدل تحميل كل الأقسام والدوران في حلقة داخل الذاكرة.
 * النتيجة مطابقة تماماً للتنفيذ القديم: المعرّف نفسه + كل الأحفاد.
 */
import { db } from "@/lib/db";

function toLatinSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** slug فريد باستعلام واحد بدل استعلام لكل محاولة. */
export async function uniqueSlug(
  value: string,
  excludeId?: string,
): Promise<string> {
  const base = toLatinSlug(value) || `category-${Date.now().toString(36)}`;
  const existing = await db.category.findMany({
    where: excludeId ? { id: { not: excludeId } } : {},
    select: { slug: true },
  });
  const taken = new Set(existing.map((category) => category.slug));

  let candidate = base;
  let counter = 2;
  while (taken.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

/**
 * كل أحفاد قسم ما (بما فيه المعرّف نفسه) في استعلام عودي واحد.
 * استخدمنا UNION لا UNION ALL كي لا يدور الاستعلام إلى الأبد لو وُجدت حلقة
 * في بيانات الأقسام — وهو ما كانت تفعله الحلقة القديمة أيضاً بالتوقف التلقائي.
 */
export async function descendantIds(categoryId: string): Promise<string[]> {
  const rows = await db.$queryRaw<Array<{ id: string }>>`
    WITH RECURSIVE tree AS (
      SELECT id, "parentId" FROM categories WHERE id = ${categoryId}
      UNION
      SELECT c.id, c."parentId" FROM categories c
      INNER JOIN tree t ON c."parentId" = t.id
    )
    SELECT id FROM tree
  `;
  return rows.map((row) => row.id);
}
