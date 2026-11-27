/**
 * زينة ستور — صلاحيات المحافظات والتوصيل
 * ----------------------------------------------------------------------------
 * صلاحية `manageGovernorates` القديمة تعني وصولاً كاملاً (توافقاً مع الأدوار
 * الموجودة). الصلاحيات الأربع الجديدة تسمح للإدارة بمنح وصول دقيق:
 * عرض فقط، إضافة، تعديل/إظهار وإخفاء، أو حذف.
 */

export const GOVERNORATE_PERMISSION_KEYS = {
  view: "viewGovernorates",
  create: "createGovernorates",
  update: "updateGovernorates",
  delete: "deleteGovernorates",
  manage: "manageGovernorates",
} as const;

/** كل الصلاحيات التي تسمح بالدخول إلى تبويب المحافظات (عرضاً على الأقل). */
export const GOVERNORATE_ACCESS_KEYS = [
  GOVERNORATE_PERMISSION_KEYS.view,
  GOVERNORATE_PERMISSION_KEYS.create,
  GOVERNORATE_PERMISSION_KEYS.update,
  GOVERNORATE_PERMISSION_KEYS.delete,
  GOVERNORATE_PERMISSION_KEYS.manage,
] as const;

/** صلاحيات الكتابة المطلوبة لكل عملية على الخادم. */
export const GOVERNORATE_CREATE_KEYS = [
  GOVERNORATE_PERMISSION_KEYS.create,
  GOVERNORATE_PERMISSION_KEYS.manage,
] as const;

export const GOVERNORATE_UPDATE_KEYS = [
  GOVERNORATE_PERMISSION_KEYS.update,
  GOVERNORATE_PERMISSION_KEYS.manage,
] as const;

export const GOVERNORATE_DELETE_KEYS = [
  GOVERNORATE_PERMISSION_KEYS.delete,
  GOVERNORATE_PERMISSION_KEYS.manage,
] as const;

export interface GovernorateCapabilities {
  /** أدمن: كل الصلاحيات ضمناً. */
  isAdmin: boolean;
  /** يملك `manageGovernorates` أو هو أدمن. */
  hasFullAccess: boolean;
  /** يستطيع فتح التبويب ورؤية القائمة. */
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  /** يرى القائمة فقط بلا أي زر كتابة. */
  isReadOnly: boolean;
}

/**
 * يحوّل قائمة الصلاحيات الفعلية إلى قدرات واضحة للواجهة والخادم.
 * أي صلاحية كتابة تمنح العرض ضمناً حتى لا يُقفل الموظف خارج التبويب.
 */
export function getGovernorateCapabilities(
  permissions: Iterable<string> | null | undefined,
  isAdmin = false,
): GovernorateCapabilities {
  const set =
    permissions instanceof Set ? permissions : new Set(permissions ?? []);
  const hasFullAccess = isAdmin || set.has(GOVERNORATE_PERMISSION_KEYS.manage);

  const canCreate =
    hasFullAccess || set.has(GOVERNORATE_PERMISSION_KEYS.create);
  const canUpdate =
    hasFullAccess || set.has(GOVERNORATE_PERMISSION_KEYS.update);
  const canDelete =
    hasFullAccess || set.has(GOVERNORATE_PERMISSION_KEYS.delete);
  const canView =
    hasFullAccess ||
    set.has(GOVERNORATE_PERMISSION_KEYS.view) ||
    canCreate ||
    canUpdate ||
    canDelete;

  return {
    isAdmin,
    hasFullAccess,
    canView,
    canCreate,
    canUpdate,
    canDelete,
    isReadOnly: canView && !canCreate && !canUpdate && !canDelete,
  };
}
