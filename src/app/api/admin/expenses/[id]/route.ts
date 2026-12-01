import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    amount: z.number().finite().positive().max(1_000_000_000).optional(),
    category: z
      .enum(["SHIPPING", "MARKETING", "RENT", "SUPPLIES", "MAINTENANCE", "SALARY", "OTHER"])
      .optional(),
    note: z.string().trim().max(300).optional(),
    spentAt: z.string().datetime().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

async function guardWrite(request: NextRequest) {
  const guard = await requirePermission(request, "manageExpenses");
  if (!guard.ok) return guard;

  const limit = await checkRateLimit(`expense_write_${guard.user.id}`, 30, 60000);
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
      action: "EXPENSE_STEP_UP_REQUIRED",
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
  const guard = await guardWrite(request);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const parsed = updateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات المصروف غير صالحة" },
      { status: 400 },
    );
  }

  const existing = await db.expense.findUnique({
    where: { id },
    select: { id: true, category: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "المصروف غير موجود" }, { status: 404 });
  }

  const body = parsed.data;
  const expense = await db.expense.update({
    where: { id },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.amount !== undefined ? { amount: body.amount } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.note !== undefined ? { note: body.note || null } : {}),
      ...(body.spentAt !== undefined ? { spentAt: new Date(body.spentAt) } : {}),
    },
  });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.EXPENSE_UPDATED,
    targetType: "Expense",
    targetId: id,
    metadata: { beforeCategory: existing.category, changes: Object.keys(body) },
  });

  return NextResponse.json({ expense });
}

export async function DELETE(request: NextRequest, context: RouteParams) {
  const guard = await guardWrite(request);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  const existing = await db.expense.findUnique({
    where: { id },
    select: { id: true, category: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "المصروف غير موجود" }, { status: 404 });
  }

  await db.expense.delete({ where: { id } });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.EXPENSE_DELETED,
    targetType: "Expense",
    targetId: id,
    metadata: { category: existing.category },
  });

  return NextResponse.json({ success: true });
}
