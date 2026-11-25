-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "idleExpiresAt" TIMESTAMP(3),
ADD COLUMN     "stepUpAt" TIMESTAMP(3);
