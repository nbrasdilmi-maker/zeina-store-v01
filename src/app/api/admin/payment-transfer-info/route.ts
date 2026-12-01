import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { sealPaymentValue, unsealPaymentValue } from "@/lib/payment-accounts";

export const dynamic = "force-dynamic";

const SETTING_KEY = "storefront:payment-transfer";

interface TransferInfo {
  name: string;
  phone: string;
}

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(40),
});

async function readInfo(): Promise<TransferInfo | null> {
  const setting = await db.setting.findUnique({
    where: { key: SETTING_KEY },
    select: { value: true },
  });
  if (!setting) return null;

  const plain = unsealPaymentValue(setting.value);
  if (!plain) return null;
  try {
    const parsed = JSON.parse(plain) as Partial<TransferInfo>;
    if (typeof parsed.name !== "string" || typeof parsed.phone !== "string") {
      return null;
    }
    return { name: parsed.name, phone: parsed.phone };
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const guard = await requirePermission(request, "managePaymentAccounts");
  if (!guard.ok) return guard.response;

  return NextResponse.json(
    { info: await readInfo() },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function PUT(request: NextRequest) {
  const guard = await requirePermission(request, "managePaymentAccounts");
  if (!guard.ok) return guard.response;

  const limit = await checkRateLimit(`payment_transfer_write_${guard.user.id}`, 20, 60000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "PAYMENT_TRANSFER_STEP_UP_REQUIRED",
      userId: guard.user.id,
      status: "BLOCKED",
    });
    return NextResponse.json(
      { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
      { status: 403 },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات الحوالة غير صالحة" },
      { status: 400 },
    );
  }

  const value = sealPaymentValue(JSON.stringify(parsed.data));
  await db.setting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value: value ?? "" },
    update: { value: value ?? "" },
  });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PAYMENT_TRANSFER_INFO_UPDATED,
    targetType: "StorefrontSetting",
    targetId: SETTING_KEY,
    metadata: { updated: true },
  });

  void broadcastStoreUpdate({ type: "all" });

  return NextResponse.json({ info: parsed.data });
}
