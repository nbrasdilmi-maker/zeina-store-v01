import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-api";
import { isValidPermission, PERMISSION_KEYS } from "@/lib/permissions";
import {
  broadcastUserUpdate,
  REALTIME_EVENTS,
  triggerRealtime,
} from "@/lib/realtime-server";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { revokeAllUserSessions } from "@/lib/session";

export const dynamic = "force-dynamic";

type OverrideValue = "allow" | "deny";

function computeEffective(
  rolePermissions: string[],
  overrides: Array<{ permissionKey: string; value: string }>,
  roleActive: boolean,
): string[] {
  // دور معطّل ⇒ الاستثناءات لا تعمل وحدها.
  if (!roleActive) return [];
  const effective = new Set(rolePermissions.filter(isValidPermission));
  for (const override of overrides) {
    if (!isValidPermission(override.permissionKey)) continue;
    if (override.value === "allow") effective.add(override.permissionKey);
    if (override.value === "deny") effective.delete(override.permissionKey);
  }
  return [...effective];
}

/** قراءة قوالب الأدوار والموظفين والصلاحيات الفعلية. */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const [roles, users, assignments, overrides] = await Promise.all([
    db.functionalRole.findMany({
      where: { isActive: true },
      include: { permissions: true },
      orderBy: { nameAr: "asc" },
    }),
    db.user.findMany({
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
    }),
    db.userFunctionalRole.findMany({
      include: { functionalRole: { include: { permissions: true } } },
    }),
    db.userPermissionOverride.findMany(),
  ]);

  const assignmentByUser = new Map(
    assignments.map((assignment) => [assignment.userId, assignment]),
  );
  const overridesByUser = new Map<string, Array<{ permissionKey: string; value: string }>>();
  for (const override of overrides) {
    const list = overridesByUser.get(override.userId) ?? [];
    list.push({ permissionKey: override.permissionKey, value: override.value });
    overridesByUser.set(override.userId, list);
  }

  const staff = users.map((user) => {
    const assignment = assignmentByUser.get(user.id);
    const userOverrides = overridesByUser.get(user.id) ?? [];
    const role = assignment?.functionalRole;
    const rolePermissions =
      role?.isActive === false
        ? []
        : (role?.permissions ?? []).map((row) => row.permissionKey);

    return {
      ...user,
      functionalRoleId: assignment?.functionalRoleId ?? null,
      functionalRoleNameAr: role?.nameAr ?? null,
      overrides: userOverrides,
      effectivePermissions: computeEffective(
        rolePermissions,
        userOverrides,
        role?.isActive === true,
      ),
    };
  });

  return NextResponse.json({
    roles: roles.map((role) => ({
      id: role.id,
      name: role.name,
      nameAr: role.nameAr,
      description: role.description,
      permissions: role.permissions.map((row) => row.permissionKey),
    })),
    staff,
    catalog: PERMISSION_KEYS,
  });
}

/** تعيين دور وظيفي واستثناءات فردية لمستخدم (ADMIN فقط). */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const roleId = typeof body?.roleId === "string" && body.roleId ? body.roleId : null;
  const rawOverrides = Array.isArray(body?.overrides) ? body.overrides : [];

  if (!userId) {
    return NextResponse.json({ error: "المستخدم مطلوب" }, { status: 400 });
  }
  const target = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!target) {
    return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
  }

  if (roleId) {
    const role = await db.functionalRole.findFirst({
      where: { id: roleId, isActive: true },
      select: { id: true },
    });
    if (!role) {
      return NextResponse.json({ error: "الدور الوظيفي غير موجود أو معطّل" }, { status: 400 });
    }
  }

  const overrides: Array<{ permissionKey: string; value: OverrideValue }> = [];
  for (const item of rawOverrides) {
    const key = typeof item?.permissionKey === "string" ? item.permissionKey : "";
    const value = item?.value;
    if (!isValidPermission(key)) {
      return NextResponse.json({ error: `صلاحية غير معروفة: ${key}` }, { status: 400 });
    }
    if (value !== "allow" && value !== "deny") {
      return NextResponse.json({ error: "قيمة الاستثناء غير صحيحة" }, { status: 400 });
    }
    overrides.push({ permissionKey: key, value });
  }

  await db.$transaction(async (tx) => {
    if (roleId) {
      await tx.userFunctionalRole.upsert({
        where: { userId },
        update: { functionalRoleId: roleId, assignedById: guard.user.id },
        create: { userId, functionalRoleId: roleId, assignedById: guard.user.id },
      });
    } else {
      await tx.userFunctionalRole.deleteMany({ where: { userId } });
    }

    await tx.userPermissionOverride.deleteMany({ where: { userId } });
    if (overrides.length > 0) {
      await tx.userPermissionOverride.createMany({
        data: overrides.map((override) => ({ ...override, userId })),
      });
    }
  });

  // أي تغيير في الصلاحيات أو الدور الوظيفي يُبطل الجلسات الحالية فوراً.
  await revokeAllUserSessions(userId, "PERMISSION_CHANGED");

  await Promise.allSettled([
    broadcastUserUpdate({ userId, action: roleId ? "role_changed" : "updated" }),
    triggerRealtime(`user:${userId}`, REALTIME_EVENTS.PERMISSION_CHANGED, { userId }),
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.PERMISSION_CHANGED, { userId }),
    ...(roleId
      ? [triggerRealtime("role:ADMIN", REALTIME_EVENTS.ROLE_CHANGED, { userId })]
      : []),
  ]);
  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.PERMISSION_CHANGED,
    targetType: "User",
    targetId: userId,
    metadata: {
      roleId,
      overrideKeys: overrides.map((override) => override.permissionKey),
    },
  });

  return NextResponse.json({ success: true });
}
