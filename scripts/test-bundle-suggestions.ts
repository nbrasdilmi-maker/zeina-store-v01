/**
 * فحص وحدة لمنطق اقتراحات العروض الجماعية (بلا قاعدة بيانات).
 * Run: npx tsx scripts/test-bundle-suggestions.ts
 */
import assert from "node:assert";
import { buildBundleSuggestions } from "../src/lib/bundle-suggestions";

const now = new Date("2026-12-06T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

const products = [
  // راكد نهائياً (بلا بيع) — مرشح أساسي
  { id: "stagnant-1", nameAr: "عطر راكد", price: 100, stock: 5, isActive: true, costPrice: 60, categoryId: "cat-perfume", categoryNameAr: "العطور", createdAt: daysAgo(200) },
  // راكد منذ 120 يوماً
  { id: "stagnant-2", nameAr: "كريم راكد", price: 50, stock: 3, isActive: true, costPrice: null, categoryId: "cat-skin", categoryNameAr: "العناية", createdAt: daysAgo(300) },
  // بيع حديث — ليس راكداً
  { id: "fresh-1", nameAr: "منتج نشط", price: 80, stock: 9, isActive: true, costPrice: 40, categoryId: "cat-perfume", categoryNameAr: "العطور", createdAt: daysAgo(10) },
  // راكد لكن مخزونه صفر — يُستبعد
  { id: "stagnant-oos", nameAr: "راكد بلا مخزون", price: 70, stock: 0, isActive: true, costPrice: 30, categoryId: "cat-perfume", categoryNameAr: "العطور", createdAt: daysAgo(250) },
  // رفيق مبيع قوي في نفس الفئة
  { id: "best-1", nameAr: "الأعلى مبيعاً عطور", price: 120, stock: 7, isActive: true, costPrice: 70, categoryId: "cat-perfume-sub", categoryNameAr: "عطور فرعية", createdAt: daysAgo(400) },
  { id: "best-2", nameAr: "ثاني مبيعاً عطور", price: 90, stock: 4, isActive: true, costPrice: 50, categoryId: "cat-perfume", categoryNameAr: "العطور", createdAt: daysAgo(20) },
  // موجود في عرض نشط — يُستبعد رفيقاً وأساسياً
  { id: "in-bundle", nameAr: "داخل عرض نشط", price: 60, stock: 6, isActive: true, costPrice: 35, categoryId: "cat-perfume", categoryNameAr: "العطور", createdAt: daysAgo(100) },
  // مبيع قوي لكن فئة أخرى — لا يدخل روتين العطور
  { id: "other-cat", nameAr: "مكياج مبيع", price: 45, stock: 8, isActive: true, costPrice: 20, categoryId: "cat-makeup", categoryNameAr: "المكياج", createdAt: daysAgo(90) },
];

const sales = new Map([
  ["stagnant-2", { soldQty: 4, lastSaleAt: daysAgo(120) }],
  ["fresh-1", { soldQty: 9, lastSaleAt: daysAgo(2) }],
  ["best-1", { soldQty: 50, lastSaleAt: daysAgo(1) }],
  ["best-2", { soldQty: 20, lastSaleAt: daysAgo(3) }],
  ["in-bundle", { soldQty: 99, lastSaleAt: daysAgo(1) }],
  ["other-cat", { soldQty: 80, lastSaleAt: daysAgo(1) }],
]);

const suggestions = buildBundleSuggestions({
  products,
  salesByProductId: sales,
  activeBundleProductIds: ["in-bundle"],
  descendantIdsByCategoryId: {
    "cat-perfume": ["cat-perfume", "cat-perfume-sub"],
    "cat-skin": ["cat-skin"],
  },
  daysStagnant: 90,
  routineSize: 4,
  limit: 12,
  now,
});

assert.ok(suggestions.length >= 1, "يوجد اقتراح واحد على الأقل");
const first = suggestions[0];
assert.strictEqual(first.anchorId, "stagnant-1", "الأقدم ركوداً (بلا بيع نهائياً) أولاً");
assert.strictEqual(first.neverSold, true);
assert.strictEqual(first.daysStagnant, 200);
assert.strictEqual(first.stockValue, 300, "5 × 60");
assert.deepStrictEqual(
  first.companionIds,
  ["best-1", "best-2", "fresh-1"],
  "الرفقاء الأعلى مبيعاً في نفس شجرة الفئة حتى اكتمال الروتين (٤ كلياً)",
);
assert.ok(!first.productIds.includes("in-bundle"), "المستبعد لعرض نشط");
assert.ok(!first.productIds.includes("other-cat"), "فئة أخرى مستبعدة");
assert.strictEqual(first.totalOriginalPrice, 100 + 120 + 90 + 80);
assert.strictEqual(first.suggestedDiscountPercent, 10);

// الثاني: راكد منذ 120 يوماً بلا رفقاء في فئته ⇒ يُتخطى (لا روتين بلا رفقاء)
assert.ok(
  !suggestions.some((s) => s.anchorId === "stagnant-2"),
  "راكد بلا رفقاء مبيعين في فئته يُستبعد",
);
assert.ok(
  !suggestions.some((s) => s.anchorId === "stagnant-oos"),
  "بلا مخزون يُستبعد",
);
assert.ok(
  !suggestions.some((s) => s.anchorId === "fresh-1"),
  "المبيع حديثاً ليس راكداً",
);

console.log("RESULT: bundle suggestions checks passed");
