import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAnyPermission, requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  orderId: z.string().min(1),
  reason: z.string().trim().min(2).max(300),
});

export async function GET(request: NextRequest) {
  const guard = await requireAnyPermission(request, ["viewReports", "manageExpenses"]);
  if (!guard.ok) return guard.response;

  const returns = await db.orderReturn.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      amount: true,
      reason: true,
      status: true,
      createdAt: true,
      order: {
        select: {
          id: true,
          status: true,
          totalAmount: true,
          customer: { select: { name: true } },
        },
      },
      createdBy: { select: { name: true } },
    },
  });

  return NextResponse.json(
    { returns },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(request: NextRequest) {
  const guard = await requirePermission(request, "manageExpenses");
  if (!guard.ok) return guard.response;

  const limit = await checkRateLimit(`return_write_${guard.user.id}`, 20, 60000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "RETURN_STEP_UP_REQUIRED",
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
      { error: parsed.error.issues[0]?.message || "بيانات المرتجع غير صالحة" },
      { status: 400 },
    );
  }

  const { orderId, reason } = parsed.data;
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { id: true, status: true, totalAmount: true },
  });
  if (!order || !["DELIVERED", "COMPLETED"].includes(order.status)) {
    return NextResponse.json(
      { error: "الطلب غير موجود أو غير مسلَّم" },
      { status: 404 },
    );
  }

  const existing = await db.orderReturn.findFirst({
    where: { orderId },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "يوجد مرتجع مسجّل لهذا الطلب بالفعل" },
      { status: 409 },
    );
  }

  const record = await db.orderReturn.create({
    data: {
      orderId,
      amount: order.totalAmount,
      reason,
      status: "RECORDED",
      createdById: guard.user.id,
    },
  });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.RETURN_RECORDED,
    targetType: "OrderReturn",
    targetId: record.id,
    metadata: { orderId, status: "RECORDED" },
  });

  return NextResponse.json({ return: record }, { status: 201 });
}
