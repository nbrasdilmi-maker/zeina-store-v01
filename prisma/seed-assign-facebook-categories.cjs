/**
 * زينة ستور — إصلاح ربط منتجات فيسبوك بالأقسام
 * المشكلة: إذا نُفّذ بذور المنتجات قبل إنشاء الأقسام الأساسية، تبقى
 * المنتجات بدون قسم (categoryId = null).
 * هذا السكربت آمن ومتكرر: يربط فقط المنتجات التي بلا قسم.
 */
const fs = require("fs");
const path = require("path");

const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();

const products = JSON.parse(
  fs.readFileSync(path.join(__dirname, "facebook-products.json"), "utf8"),
);

(async () => {
  const categories = await db.category.findMany({
    where: { },
    select: { id: true, slug: true },
  });
  const categoryBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  let assigned = 0;
  let missingCategory = 0;
  let skipped = 0;

  for (const item of products) {
    const product = await db.product.findFirst({
      where: { sku: item.sku },
      select: { id: true, categoryId: true },
    });

    if (!product) {
      skipped += 1;
      continue;
    }

    if (product.categoryId) {
      skipped += 1;
      continue;
    }

    const categoryId = categoryBySlug.get(item.cat);
    if (!categoryId) {
      missingCategory += 1;
      continue;
    }

    await db.product.update({
      where: { id: product.id },
      data: { categoryId },
    });
    assigned += 1;
  }

  console.log(
    `FB_CATEGORY_ASSIGN_DONE assigned=${assigned} skipped=${skipped} missing_category=${missingCategory}`,
  );
})()
  .catch((error) => {
    console.error("FB_CATEGORY_ASSIGN_ERROR", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
