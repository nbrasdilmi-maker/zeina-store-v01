-- DropForeignKey
ALTER TABLE "advertisements" DROP CONSTRAINT "advertisements_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "categories" DROP CONSTRAINT "categories_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "hero_banners" DROP CONSTRAINT "hero_banners_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "inventory_transactions" DROP CONSTRAINT "inventory_transactions_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "media_assets" DROP CONSTRAINT "media_assets_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "merchants" DROP CONSTRAINT "merchants_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "messages" DROP CONSTRAINT "messages_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "products" DROP CONSTRAINT "products_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_demoSessionId_fkey";

-- DropForeignKey
ALTER TABLE "users" DROP CONSTRAINT "users_demoSessionId_fkey";

-- DropIndex
DROP INDEX "media_assets_demoSessionId_idx";

-- AlterTable
ALTER TABLE "advertisements" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "categories" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "conversations" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "hero_banners" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "inventory_transactions" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "media_assets" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "merchants" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "messages" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "notifications" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "orders" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "products" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "reviews" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "suppliers" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "transactions" DROP COLUMN "demoSessionId";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "demoSessionId";

-- DropTable
DROP TABLE "demo_sessions";

