-- ==========================================================
--  زينة ستور — دفتر إشعارات دائم (C2)
--  جدول جديد فقط؛ لا يتغيّر أي جدول موجود ولا أي بيانات.
-- ==========================================================

CREATE TABLE "notification_jobs" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "userId" TEXT,
    "payload" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notification_jobs_status_createdAt_idx"
    ON "notification_jobs"("status", "createdAt");

CREATE INDEX "notification_jobs_orderId_idx"
    ON "notification_jobs"("orderId");
