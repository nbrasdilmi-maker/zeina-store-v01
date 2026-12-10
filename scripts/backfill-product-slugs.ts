/**
 * ZS-23 — تعبئة slugs المنتجات الموجودة مسبقاً (التي slug فيها NULL).
 * يُشغَّل مرة واحدة بعد ترحيل `add_product_slug`. آمن للتكرار (يعالج NULL فقط).
 * الاستخدام: npx tsx scripts/backfill-product-slugs.ts
 * (يقرأ DATABASE_URL من .env.local إن لم يكن مضبوطاً في البيئة.)
 */
import { PrismaClient } from "@prisma/client";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

{
  // ملاحظة: tsx يحمّل .env.local تلقائياً قبل هذا الكود، فنفرض القيمة دائماً.
  const envPath = join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local");
  if (existsSync(envPath)) {
    // نفضّل DIRECT_URL (دور المالك) لصلاحيات التعبئة؛ كلمة دور التطبيق في
    // .env.local المحلي قد تكون قديمة بعد التدوير.
    let databaseUrl: string | undefined;
    let directUrl: string | undefined;
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const mDb = line.match(/^\s*DATABASE_URL\s*=\s*"?([^"\r\n]+)"?\s*$/);
      if (mDb && !databaseUrl) databaseUrl = mDb[1].trim();
      const mDirect = line.match(/^\s*DIRECT_URL\s*=\s*"?([^"\r\n]+)"?\s*$/);
      if (mDirect && !directUrl) directUrl = mDirect[1].trim();
    }
    if (directUrl || databaseUrl) process.env.DATABASE_URL = directUrl || databaseUrl;
  }
}

const prisma = new PrismaClient();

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

async function uniqueSlugFor(name: string, nameAr: string, id: string): Promise<string> {
  const base = toLatinSlug(name) || toLatinSlug(nameAr) || `product-${id.slice(-6)}`;
  let candidate = base;
  let counter = 2;
  while (await prisma.product.findFirst({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

async function main() {
  const pending = await prisma.product.findMany({
    where: { slug: null },
    select: { id: true, name: true, nameAr: true },
  });
  for (const p of pending) {
    const slug = await uniqueSlugFor(p.name, p.nameAr, p.id);
    await prisma.product.update({ where: { id: p.id }, data: { slug } });
    console.log(`${p.id} -> ${slug}`);
  }
  console.log(`BACKFILL_DONE count=${pending.length}`);
}

main()
  .catch((e) => {
    console.error("BACKFILL_FAIL", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
