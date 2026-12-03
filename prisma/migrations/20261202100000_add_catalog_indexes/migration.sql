-- ==========================================================
--  زينة ستور — فهارس الكتالوج والطلبات (H1)
--  تُسرّع نقاط القراءة الأكثر استخداماً في المتجر ولوحة الإدارة.
--  لا تُغيّر أي بيانات — CREATE INDEX فقط.
-- ==========================================================

-- المنتجات: قائمة المتجر (نشطة + ترتيب بالأحدث)، التصفية بالقسم/المميز/المندوبة/التاجر
CREATE INDEX IF NOT EXISTS "products_isActive_createdAt_idx" ON "products"("isActive", "createdAt");
CREATE INDEX IF NOT EXISTS "products_categoryId_isActive_idx" ON "products"("categoryId", "isActive");
CREATE INDEX IF NOT EXISTS "products_isFeatured_isActive_idx" ON "products"("isFeatured", "isActive");
CREATE INDEX IF NOT EXISTS "products_agentId_idx" ON "products"("agentId");
CREATE INDEX IF NOT EXISTS "products_merchantId_idx" ON "products"("merchantId");

-- الطلبات: طلبات العميل، لوحة الأدمن، طابور المندوبات، طلبات الكابتن
CREATE INDEX IF NOT EXISTS "orders_customerId_createdAt_idx" ON "orders"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "orders_status_createdAt_idx" ON "orders"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "orders_agentId_idx" ON "orders"("agentId");
CREATE INDEX IF NOT EXISTS "orders_deliveryAgentId_idx" ON "orders"("deliveryAgentId");

-- بنود الطلبات: ربط الطلب ببنوده + إحصاءات المنتجات
CREATE INDEX IF NOT EXISTS "order_items_orderId_idx" ON "order_items"("orderId");
CREATE INDEX IF NOT EXISTS "order_items_productId_idx" ON "order_items"("productId");
