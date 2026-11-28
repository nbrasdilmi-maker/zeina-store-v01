import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-api";
import { isValidPermission, PERMISSION_KEYS } from "@/lib/permissions";
import { sealPermissions } from "@/lib/permission-security";
import { getUserEffectivePermissions } from "@/lib/effective-permissions";
import {
  broadcastUserUpdate,
  REALTIME_EVENTS,
  triggerRealtime,
} from "@/lib/realtime-server";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { revokeAllUserSessions } from "@/lib/session";

export const dynamic = "force-dynamic";

/** قراءة الموظفين والصلاحيات الفعلية — ADMIN فقط. */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const users = await db.user.findMany({
    where: { role: { not: "GUEST" } },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const staff = await Promise.all(
    users.map(async (user) => ({
      ...user,
      // حقول توافق مؤقتة حتى تُعاد كتابة الواجهة في المرحلة 4
      functionalRoleId: null,
      functionalRoleNameAr: null,
      overrides: [],
      effectivePermissions: await getUserEffectivePermissions(user.id, user.role),
    })),
  );

  return NextResponse.json({
    roles: [],
    staff,
    catalog: PERMISSION_KEYS,
  });
}

/** حفظ صلاحيات مستخدم — ADMIN فقط. القيم تُخزَّن مشفّرة. */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const rawPermissions = Array.isArray(body?.permissions) ? body.permissions : [];

  if (!userId) {
    return NextResponse.json({ error: "المستخدم مطلوب" }, { status: 400 });
  }
  const target = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!target) {
    return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
  }
  if (target.role === "ADMIN") {
    return NextResponse.json(
      { error: "الأدمن يملك كل الصلاحيات ولا يمكن تقييده" },
      { status: 400 },
    );
  }

  const next = new Set<string>();
  for (const item of rawPermissions) {
    const key = typeof item === "string" ? item : "";
    if (!isValidPermission(key)) {
      return NextResponse.json({ error: `صلاحية غير معروفة: ${key}` }, { status: 400 });
    }
    next.add(key);
  }

  await db.user.update({
    where: { id: userId },
    data: { permissions: sealPermissions([...next]) },
  });

  // أي تغيير في الصلاحيات يُبطل الجلسات الحالية فوراً.
  await revokeAllUserSessions(userId, "PERMISSION_CHANGED");

  await Promise.allSettled([
    broadcastUserUpdate({ userId, action: "updated" }),
    triggerRealtime(`user:${userId}`, REALTIME_EVENTS.PERMISSION_CHANGED, { userId }),
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.PERMISSION_CHANGED, { userId }),
  ]);
  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PERMISSION_CHANGED,
    targetType: "User",
    targetId: userId,
    metadata: { grantedKeys: [...next] },
  });

  return NextResponse.json({ success: true });
}
