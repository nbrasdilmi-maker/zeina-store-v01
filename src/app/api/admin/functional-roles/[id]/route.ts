import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { revokeAllUserSessions } from "@/lib/session";
import { REALTIME_EVENTS, triggerRealtime } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/** تفعيل/تعطيل دور وظيفي — ADMIN فقط. */
export async function PATCH(req: NextRequest, context: RouteParams) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  if (typeof body?.isActive !== "boolean") {
    return NextResponse.json({ error: "قيمة isActive مطلوبة" }, { status: 400 });
  }

  const role = await db.functionalRole.findUnique({
    where: { id },
    select: { id: true, nameAr: true, isActive: true },
  });
  if (!role) {
    return NextResponse.json({ error: "الدور الوظيفي غير موجود" }, { status: 404 });
  }

  const updated = await db.functionalRole.update({
    where: { id },
    data: { isActive: body.isActive },
    select: { id: true, nameAr: true, isActive: true },
  });

  const assignments = await db.userFunctionalRole.findMany({
    where: { functionalRoleId: id },
    select: { userId: true },
  });

  await Promise.allSettled([
    ...assignments.map((assignment) =>
      revokeAllUserSessions(assignment.userId, "FUNCTIONAL_ROLE_CHANGED"),
    ),
    ...assignments.map((assignment) =>
      triggerRealtime(
        `user:${assignment.userId}`,
        REALTIME_EVENTS.PERMISSION_CHANGED,
        { roleId: id, active: updated.isActive },
      ),
    ),
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.PERMISSION_CHANGED, {
      roleId: id,
      active: updated.isActive,
    }),
  ]);

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: updated.isActive
      ? AUDIT_ACTIONS.FUNCTIONAL_ROLE_ENABLED
      : AUDIT_ACTIONS.FUNCTIONAL_ROLE_DISABLED,
    targetType: "FunctionalRole",
    targetId: id,
    metadata: {
      nameAr: updated.nameAr,
      isActive: updated.isActive,
      affectedUsers: assignments.length,
    },
  });

  return NextResponse.json({ success: true, role: updated });
}

export async function DELETE() {
  return NextResponse.json(
    { error: "لا يمكن حذف الأدوار الوظيفية؛ يمكن تعطيلها فقط" },
    { status: 403 },
  );
}
