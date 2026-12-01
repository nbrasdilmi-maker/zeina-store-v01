-- ==========================================================
--  زينة ستور — منع تكرار الطلبات (Idempotency)
--  مفتاح فريد لكل محاولة دفع داخل حساب العميل نفسه.
--  القيم NULL مسموح بها ⇒ الطلبات القديمة لا تتأثر.
-- ==========================================================

ALTER TABLE "orders" ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "orders_customerId_idempotencyKey_key"
  ON "orders"("customerId", "idempotencyKey");
