/**
 * زينة ستور — فحص سلامة الكتالوج (لا يغيّر أي بيانات)
 * الهدف: التأكد أن الأقسام (15) والفئات الفرعية (65) والمنتجات (35) مكتملة
 * وأن كل منتج مرتبط بقسم صالح.
 */
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();

(async () => {
  const tops = await db.category.count({
    where: { parentId: null } });
  const subs = await db.category.count({
    where: { parentId: { not: null } } });
  const products = await db.product.count({ where: { } });
  const orphanProducts = await db.product.count({
    where: {
      OR: [{ categoryId: null }, { categoryId: { notIn: [] } }] } });

  const realOrphans = await db.$queryRaw`
    SELECT count(*)::int AS count
    FROM products p
    LEFT JOIN categories c ON c.id = p."categoryId"
    WHERE p."categoryId" IS NOT NULL AND c.id IS NULL
  `;

  const nullCategories = await db.product.count({
    where: { categoryId: null } });

  console.log(
    `CATALOG_VERIFY tops=${tops} subs=${subs} products=${products} products_without_category=${nullCategories} products_with_invalid_category=${realOrphans[0]?.count ?? 0}`,
  );

  const expected = { tops: 15, subs: 65, products: 35 };
  const warnings = [];
  if (tops !== expected.tops) warnings.push(`الأقسام الرئيسية ${tops} (المتوقع ${expected.tops})`);
  if (subs !== expected.subs) warnings.push(`الفئات الفرعية ${subs} (المتوقع ${expected.subs})`);
  if (products !== expected.products) warnings.push(`المنتجات ${products} (المتوقع ${expected.products})`);
  if (nullCategories > 0) warnings.push(`${nullCategories} منتج بدون قسم`);

  if (warnings.length > 0) {
    console.log(`CATALOG_VERIFY_WARNINGS ${warnings.join(" | ")}`);
  } else {
    console.log("CATALOG_VERIFY_OK كل البيانات مكتملة ومطابقة");
  }
})()
  .catch((error) => {
    console.error("CATALOG_VERIFY_ERROR", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
