-- العروض الجماعية (الباقات) — إضافة آمنة لا تلمس الجداول القائمة
CREATE TABLE IF NOT EXISTS "bundle_offers" (
    "id" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "title" TEXT,
    "descriptionAr" TEXT,
    "image" TEXT,
    "videoUrl" TEXT,
    "price" DOUBLE PRECISION,
    "originalPrice" DOUBLE PRECISION,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "durationType" TEXT,
    "durationValue" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "bundle_offers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "bundle_offer_items" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    CONSTRAINT "bundle_offer_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "bundle_offers_isActive_archived_idx" ON "bundle_offers"("isActive", "archived");
CREATE UNIQUE INDEX IF NOT EXISTS "bundle_offer_items_offerId_productId_key" ON "bundle_offer_items"("offerId", "productId");

ALTER TABLE "bundle_offer_items" ADD CONSTRAINT "bundle_offer_items_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "bundle_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bundle_offer_items" ADD CONSTRAINT "bundle_offer_items_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
