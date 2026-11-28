-- حقول العرض الخاصة بحسابات الدفع (محافظ/بنوك).
-- تُخزَّن الأرقام والأسماء مشفّرة من مستوى التطبيق.
ALTER TABLE "payment_accounts"
  ADD COLUMN "iconUrl" TEXT,
  ADD COLUMN "recipientName" TEXT,
  ADD COLUMN "phone" TEXT;
