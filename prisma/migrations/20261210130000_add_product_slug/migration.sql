-- ZS-23: روابط منتجات ودية (slug) — المعرّف القديم يبقى كرابط يعاد توجيهه دائماً.
ALTER TABLE "products" ADD COLUMN "slug" TEXT;

CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
