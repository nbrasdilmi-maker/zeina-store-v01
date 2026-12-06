-- ==========================================================
--  زينة ستور — فهرس البحث النصي وفهرس إشعارات المستخدم (H1)
--  لا تُغيّر أي بيانات؛ CREATE EXTENSION و CREATE INDEX فقط.
--  يُطبَّق على قاعدة البيانات المحلية (البيئة المحاكية) أولاً.
-- ==========================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- البحث بالاسم/الرمز يستخدم ILIKE '%...%' ⇒ فهرس GIN بـpg_trgm يسرّعه.
CREATE INDEX IF NOT EXISTS "products_name_trgm_idx"
  ON "products" USING GIN ("name" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "products_nameAr_trgm_idx"
  ON "products" USING GIN ("nameAr" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "products_sku_trgm_idx"
  ON "products" USING GIN ("sku" gin_trgm_ops);

-- جرس إشعارات المستخدم: كان يعمل بفحص كامل للجدول.
CREATE INDEX IF NOT EXISTS "notifications_userId_createdAt_idx"
  ON "notifications"("userId", "createdAt");
