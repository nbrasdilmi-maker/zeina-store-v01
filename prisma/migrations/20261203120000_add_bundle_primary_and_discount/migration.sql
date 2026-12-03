-- خصم الباقة المتكاملة + تحديد المنتج الأساسي داخل العرض الجماعي

ALTER TABLE "bundle_offers"
ADD COLUMN "discountPercent" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "bundle_offer_items"
ADD COLUMN "isPrimary" BOOLEAN NOT NULL DEFAULT false;

-- تعيين منتج أساسي واحد لكل عرض موجود قبل التعديل (أول عنصر حسب المعرّف)
UPDATE "bundle_offer_items"
SET "isPrimary" = true
WHERE "id" IN (
  SELECT DISTINCT ON ("offerId") "id"
  FROM "bundle_offer_items"
  ORDER BY "offerId", "id"
);

-- فهرس لتسريع جلب المنتج الأساسي وعناصر العرض
CREATE INDEX "bundle_offer_items_offerId_isPrimary_idx"
ON "bundle_offer_items"("offerId", "isPrimary");