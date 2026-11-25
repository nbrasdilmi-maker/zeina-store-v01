-- تنظيف إشعارات نظام المحادثة القديمة قبل تغيير نوع الإشعار
DELETE FROM "notifications" WHERE "type" = 'NEW_MESSAGE';

-- AlterEnum
BEGIN;
CREATE TYPE "NotificationType_new" AS ENUM ('ORDER_NEW', 'ORDER_CONFIRMED', 'ORDER_CLAIMED', 'ORDER_SHIPPED', 'ORDER_DELIVERED', 'ORDER_CANCELLED', 'PAYMENT_SUBMITTED', 'PAYMENT_CONFIRMED', 'PAYMENT_REJECTED', 'MERCHANT_REGISTERED', 'MERCHANT_APPROVED', 'PRODUCT_NEW', 'PRODUCT_APPROVED', 'PRODUCT_REJECTED', 'NEW_COMMENT', 'NEW_RATING', 'SYSTEM');
ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING ("type"::text::"NotificationType_new");
ALTER TYPE "NotificationType" RENAME TO "NotificationType_old";
ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";
DROP TYPE "public"."NotificationType_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_agentId_fkey";

-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_customerId_fkey";

-- DropForeignKey
ALTER TABLE "inventory_transactions" DROP CONSTRAINT "inventory_transactions_productId_fkey";

-- DropForeignKey
ALTER TABLE "messages" DROP CONSTRAINT "messages_conversationId_fkey";

-- DropForeignKey
ALTER TABLE "messages" DROP CONSTRAINT "messages_senderId_fkey";

-- DropForeignKey
ALTER TABLE "products" DROP CONSTRAINT "products_supplierId_fkey";

-- DropForeignKey
ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_userId_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_orderId_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_supplierId_fkey";

-- AlterTable
ALTER TABLE "products" DROP COLUMN "supplierId";

-- DropTable
DROP TABLE "conversations";

-- DropTable
DROP TABLE "inventory_transactions";

-- DropTable
DROP TABLE "messages";

-- DropTable
DROP TABLE "suppliers";

-- DropTable
DROP TABLE "transactions";

-- DropEnum
DROP TYPE "ConversationStatus";

-- DropEnum
DROP TYPE "InventoryTransactionType";

-- DropEnum
DROP TYPE "SupplierType";

-- DropEnum
DROP TYPE "TransactionType";

