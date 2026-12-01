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

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateSchema = z
  .strictObject({
    title: z.string().trim().min(2).max(80).optional(),
    type: z.enum(["WALLET", "BANK", "TRANSFER"]).optional(),
    recipientName: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(40).optional(),
    accountNumber: z.string().trim().min(1).max(120).optional(),
    bankName: z.string().trim().max(80).optional(),
    instructions: z.string().trim().max(300).optional(),
    iconUrl: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
    order: z.number().int().min(0).max(1000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

async function guardWrite(request: NextRequest, action: string) {
  const guard = await requirePermission(request, "managePaymentAccounts");
  if (!guard.ok) return guard;

  const limit = await checkRateLimit(`payment_account_write_${guard.user.id}`, 20, 60000);
  if (!limit.allowed) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "تم تجاوز عدد المحاولات المسموحة" },
        { status: 429 },
      ),
    };
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action,
      userId: guard.user.id,
      status: "BLOCKED",
    });
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
        { status: 403 },
      ),
    };
  }

  return guard;
}

export async function PATCH(request: NextRequest, context: RouteParams) {
  const guard = await guardWrite(request, "PAYMENT_ACCOUNT_STEP_UP_REQUIRED");
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const parsed = updateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات الحساب غير صالحة" },
      { status: 400 },
    );
  }

  const existing = await paymentAccountStore.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });
  }

  const body = parsed.data;
  const data: Record<string, unknown> = {};
  if (body.title !== undefined) data.title = body.title;
  if (body.type !== undefined) data.type = body.type;
  if (body.recipientName !== undefined) data.recipientName = sealPaymentValue(body.recipientName);
  if (body.phone !== undefined) data.phone = sealPaymentValue(body.phone);
  if (body.accountNumber !== undefined) data.accountNumber = sealPaymentValue(body.accountNumber);
  if (body.bankName !== undefined) data.bankName = body.bankName || null;
  if (body.instructions !== undefined) data.instructions = sealPaymentValue(body.instructions);
  if (body.iconUrl !== undefined) data.iconUrl = normalizeIconUrl(body.iconUrl);
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (body.order !== undefined) data.order = body.order;

  const row = await paymentAccountStore.update({ where: { id }, data });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PAYMENT_ACCOUNT_UPDATED,
    targetType: "PaymentAccount",
    targetId: id,
    metadata: { title: row.title, type: row.type, isActive: row.isActive },
  });

  void broadcastStoreUpdate({ type: "all" });

  return NextResponse.json({ account: toPublicPaymentAccount(row) });
}

export async function DELETE(request: NextRequest, context: RouteParams) {
  const guard = await guardWrite(request, "PAYMENT_ACCOUNT_STEP_UP_REQUIRED");
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const existing = await paymentAccountStore.findUnique({
    where: { id },
    select: { id: true, title: true, type: true } as Record<string, unknown>,
  });
  if (!existing) {
    return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });
  }

  await paymentAccountStore.delete({ where: { id } });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PAYMENT_ACCOUNT_DELETED,
    targetType: "PaymentAccount",
    targetId: id,
    metadata: { title: existing.title, type: existing.type },
  });

  void broadcastStoreUpdate({ type: "all" });

  return NextResponse.json({ success: true });
}
