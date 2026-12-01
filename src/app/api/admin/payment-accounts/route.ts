import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import {
  normalizeIconUrl,
  paymentAccountStore,
  sealPaymentValue,
  toPublicPaymentAccount,
} from "@/lib/payment-accounts";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().trim().min(2).max(80),
  type: z.enum(["WALLET", "BANK", "TRANSFER"]),
  recipientName: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(40).optional().default(""),
  accountNumber: z.string().trim().min(1).max(120),
  bankName: z.string().trim().max(80).optional().default(""),
  instructions: z.string().trim().max(300).optional().default(""),
  iconUrl: z.string().trim().max(500).optional().default(""),
  isActive: z.boolean().optional().default(true),
  order: z.number().int().min(0).max(1000).optional().default(0),
});

export async function GET(request: NextRequest) {
  const guard = await requirePermission(request, "managePaymentAccounts");
  if (!guard.ok) return guard.response;

  const rows = await paymentAccountStore.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json(
    { accounts: rows.map(toPublicPaymentAccount) },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(request: NextRequest) {
  const guard = await requirePermission(request, "managePaymentAccounts");
  if (!guard.ok) return guard.response;

  const limit = await checkRateLimit(`payment_account_write_${guard.user.id}`, 20, 60000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "PAYMENT_ACCOUNT_STEP_UP_REQUIRED",
      userId: guard.user.id,
      status: "BLOCKED",
    });
    return NextResponse.json(
      { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
      { status: 403 },
    );
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات الحساب غير صالحة" },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const row = await paymentAccountStore.create({
    data: {
      title: body.title,
      type: body.type,
      recipientName: sealPaymentValue(body.recipientName),
      phone: sealPaymentValue(body.phone),
      accountNumber: sealPaymentValue(body.accountNumber),
      bankName: body.bankName || null,
      instructions: sealPaymentValue(body.instructions),
      iconUrl: normalizeIconUrl(body.iconUrl),
      isActive: body.isActive,
      order: body.order,
      createdById: guard.user.id,
    },
  });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PAYMENT_ACCOUNT_CREATED,
    targetType: "PaymentAccount",
    targetId: row.id,
    metadata: { title: row.title, type: row.type, isActive: row.isActive },
  });

  void broadcastStoreUpdate({ type: "all" });

  return NextResponse.json(
    { account: toPublicPaymentAccount(row) },
    { status: 201 },
  );
}
