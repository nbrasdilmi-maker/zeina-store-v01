import { db } from "@/lib/db";
import { PERMISSION_KEYS, parsePermissions } from "@/lib/permissions";

/**
 * محرك الصلاحية الفعّال.
 *
 * الترتيب المعتمد:
 * 1. ADMIN => كل الصلاحيات.
 * 2. مستخدم مرتبط بدور وظيفي نشط => صلاحيات الدور + الاستثناءات الفردية.
 *    - allow يضيف صلاحية.
 *    - deny يزيل صلاحية ويتغلب على الدور.
 * 3. مستخدم مرتبط بدور وظيفي معطّل => لا صلاحيات (الاستثناءات لا تعمل وحدها).
 * 4. مستخدم بلا دور وظيفي => نستخدم `User.permissions` القديم مؤقتاً
 *    حتى تُكمل process الترحيل، ثم يمكن إزالة هذا المسار.
 */
export async function getUserEffectivePermissions(
  userId: string,
  role: string,
): Promise<string[]> {
  if (role === "ADMIN") return [...PERMISSION_KEYS];

  const valid = new Set(PERMISSION_KEYS);

  const assignment = await db.userFunctionalRole.findUnique({
    where: { userId },
    include: {
      functionalRole: {
        include: { permissions: true },
      },
    },
  });

  // انتقال آمن: لا يوجد دور وظيفي بعد => نقرأ المصدر القديم.
  if (!assignment) {
    const legacy = await db.user.findUnique({
      where: { id: userId },
      select: { permissions: true },
    });
    return parsePermissions(legacy?.permissions);
  }

  // الدور معطّل => تسقط كل صلاحياته، والاستثناءات لا تعمل منفردة.
  if (!assignment.functionalRole.isActive) return [];

  const effective = new Set<string>();
  for (const row of assignment.functionalRole.permissions) {
    if (valid.has(row.permissionKey)) effective.add(row.permissionKey);
  }

  const overrides = await db.userPermissionOverride.findMany({
    where: { userId },
  });

  for (const override of overrides) {
    if (!valid.has(override.permissionKey)) continue;
    if (override.value === "allow") effective.add(override.permissionKey);
    if (override.value === "deny") effective.delete(override.permissionKey);
  }

  return [...effective];
}
