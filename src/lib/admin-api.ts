/**
 * زينة ستور — حرّاس الوصول إلى لوحة الإدارة (منع الخادم)
 * ----------------------------------------------------------------------------
 * كل مسارات API التي تسيّر للوحة الإدارة يجب أن تمر عبر هذه الدوال.
 * الأدمن يملك وصولاً كاملاً ضمناً؛ أما الموظفون فيُمنحون صلاحيات محددة
 * مخزَّنة في `User.permissions` (JSON).
 *
 * الاستخدام:
 *   const guard = await requirePermission(req, "manageProducts");
 *   if (!guard.ok) return guard.response;
 *   const { user } = guard;
 */
import { NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasPermission, parsePermissions } from "@/lib/permissions";

export interface GuardedUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export type GuardResult =
  | { ok: true; user: GuardedUser }
  | { ok: false; response: NextResponse };

function unauthorized(message = "يجب تسجيل الدخول للمتابعة") {
  return NextResponse.json({ error: message }, { status: 401 });
}

function forbidden(message = "لا تملك الصلاحية اللازمة لتنفيذ هذا الإجراء") {
  return NextResponse.json({ error: message }, { status: 403 });
}

/** يتحقّق من تسجيل الدخول فقط */
export async function requireAuth(req: Request): Promise<GuardResult> {
  const user = await verifyAuth(req);
  if (!user) return { ok: false, response: unauthorized() };
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

/** يتحقّق من أن المستخدم أدمن (أو يملك صلاحية محددة) */
export async function requireAdmin(req: Request): Promise<GuardResult> {
  const result = await requireAuth(req);
  if (!result.ok) return result;
  if (result.user.role !== "ADMIN") {
    return { ok: false, response: forbidden("هذه المنطقة مخصّصة للإدارة") };
  }
  return result;
}

/** يجلب صلاحيات المستخدم المخزَّنة (للأدمن: كل الصلاحيات) */
export async function getUserPermissions(userId: string, role: string): Promise<string[]> {
  if (role === "ADMIN") {
    const { PERMISSION_KEYS } = await import("@/lib/permissions");
    return [...PERMISSION_KEYS];
  }
  const row = await db.user.findUnique({
    where: { id: userId },
    select: { permissions: true },
  });
  return parsePermissions(row?.permissions);
}

/**
 * يتطلّب صلاحية محدّدة.
 * الأدمن يملكها ضمناً. الموظف يحتاجها في `User.permissions`.
 */
export async function requirePermission(
  req: Request,
  key: string,
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth;

  if (auth.user.role === "ADMIN") return auth;

  const permissions = await getUserPermissions(auth.user.id, auth.user.role);
  if (!hasPermission(permissions, key)) {
    return { ok: false, response: forbidden() };
  }
  return auth;
}

/** يتطلّب واحدةً على الأقل من عدة صلاحيات */
export async function requireAnyPermission(
  req: Request,
  keys: string[],
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth;

  if (auth.user.role === "ADMIN") return auth;

  const permissions = await getUserPermissions(auth.user.id, auth.user.role);
  if (!keys.some((k) => hasPermission(permissions, k))) {
    return { ok: false, response: forbidden() };
  }
  return auth;
}

/** يتطلّب أن يكون الدور ضمن قائمة (للمندوبين وتجار ومندوبي التوصيل) */
export async function requireRole(
  req: Request,
  roles: string[],
): Promise<GuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth;
  if (!roles.includes(auth.user.role)) {
    return { ok: false, response: forbidden("ليس لديك صلاحية للوصول لهذه الصفحة") };
  }
  return auth;
}

/** قائمة مسارات لوحة الإدارة التي يallowed الوصول إليها حسب الدور */
export const ADMIN_AREA_ROLES = ["ADMIN", "AGENT", "MERCHANT", "DELIVERY_AGENT"];
