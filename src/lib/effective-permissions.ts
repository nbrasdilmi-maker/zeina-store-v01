import { db } from "@/lib/db";
import { PERMISSION_KEYS } from "@/lib/permissions";
import { unsealPermissions } from "@/lib/permission-security";

/**
 * محرك الصلاحية الفعّال (بعد إزالة الأدوار الوظيفية القديمة).
 * 1. ADMIN => كل الصلاحيات ضمناً.
 * 2. بقية المستخدمين => القائمة المختومة والمشفّرة في User.permissions.
 *    أي قيمة تالفة أو معدَّلة تُقرأ كصفر صلاحيات (fail-closed).
 */
export async function getUserEffectivePermissions(
  userId: string,
  role: string,
): Promise<string[]> {
  if (role === "ADMIN") return [...PERMISSION_KEYS];

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { permissions: true },
  });

  const valid = new Set(PERMISSION_KEYS);
  return unsealPermissions(user?.permissions).permissions.filter((key) =>
    valid.has(key),
  );
}
