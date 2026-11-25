-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('IMAGE', 'VIDEO');

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "absolutePath" TEXT,
    "name" TEXT,
    "mimeType" TEXT,
    "size" INTEGER NOT NULL DEFAULT 0,
    "kind" "MediaKind" NOT NULL DEFAULT 'IMAGE',
    "folder" TEXT,
    "productId" TEXT,
    "uploadedById" TEXT,
    "demoSessionId" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_audits" (
    "id" TEXT NOT NULL,
    "assetIds" TEXT[],
    "urls" TEXT[],
    "freedBytes" INTEGER NOT NULL DEFAULT 0,
    "adminId" TEXT NOT NULL,
    "adminName" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_kind_idx" ON "media_assets"("kind");

-- CreateIndex
CREATE INDEX "media_assets_productId_idx" ON "media_assets"("productId");

-- CreateIndex
CREATE INDEX "media_assets_demoSessionId_idx" ON "media_assets"("demoSessionId");

-- CreateIndex
CREATE INDEX "media_audits_createdAt_idx" ON "media_audits"("createdAt");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_demoSessionId_fkey" FOREIGN KEY ("demoSessionId") REFERENCES "demo_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
