/**
 * زينة ستور — كتالوج صلاحيات لوحة الإدارة
 * ----------------------------------------------------------------------------
 * الصلاحيات تُخزَّن في حقل `User.permissions` (JSON array).
 * الأدمن يمنحها للموظفين/المندوبين بشكل كامل أو محدود.
 * كل صلاحية مرتبطة بمكوّن/صفحة في لوحة الإدارة، وتُطبَّق على الخادم
 * عبر `requirePermission` في `src/lib/admin-api.ts`.
 */
import { PERMISSION_CATALOG_V2 } from "@/lib/permissions-v2";

export interface PermissionDefinition {
  /** المفتاح المخزَّن */
  key: string;
  /** التسمية العربية المعروضة */
  label: string;
  /** وصف مختصر يوضّح ما الذي يفتحه هذا الإذن */
  description: string;
  /** المجموعة */
  group: string;
  /** المكوّن/التبويب المقابل في لوحة الإدارة */
  scope: string;
  /**
   * إذن حساس: يتطلب خطوة تأكيد إضافية عند منحه.
   * مثال: تأكيد/رفض الدفع.
   */
  sensitive?: boolean;
}

export const PERMISSION_GROUPS = [
  "الطلبات والدفع",
  "الكتالوج",
  "المستخدمون",
  "المحتوى والتخزين",
  "المالية والتقارير",
  "النظام",
  "الكباتن",
] as const;

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // ---------- الطلبات والدفع ----------
  {
    key: "viewOrders",
    label: "عرض الطلبات",
    description: "الاطلاع على قائمة الطلبات وتفاصيلها دون تعديل.",
    group: "الطلبات والدفع",
    scope: "تبويب الطلبات",
  },
  {
    key: "receiveOrders",
    label: "استقبال الطلبات",
    description: "استلام الطلبات الجديدة والعمل عليها.",
    group: "الطلبات والدفع",
    scope: "تبويب الطلبات",
  },
  {
    key: "manageOrders",
    label: "إدارة الطلبات",
    description: "تعديل حالة الطلب وبياناته وتحويله إلى التجهيز والتوصيل.",
    group: "الطلبات والدفع",
    scope: "تبويب الطلبات",
  },
  {
    key: "confirmPayments",
    label: "تأكيد ورفض الدفع",
    description: "تأكيد عمليات الدفع أو رفضها بعد مراجعة إثبات الحوالة.",
    group: "الطلبات والدفع",
    scope: "تبويب الطلبات",
    sensitive: true,
  },
  {
    key: "transferOrders",
    label: "تحويل الطلبات",
    description: "تحويل الطلب إلى كابتن التوصيل مع تحديد المبلغ المطلوب تحصيله.",
    group: "الطلبات والدفع",
    scope: "مكوّن تفاصيل الطلب",
  },

  // ---------- الكتالوج ----------
  {
    key: "viewProducts",
    label: "عرض المنتجات",
    description: "الاطلاع على قائمة المنتجات وتفاصيلها.",
    group: "الكتالوج",
    scope: "إدارة المنتجات والتصنيفات",
  },
  {
    key: "manageProducts",
    label: "نشر وتعديل المنتجات",
    description: "إضافة منتجات جديدة وتعديلها ونشرها في المتجر.",
    group: "الكتالوج",
    scope: "إدارة المنتجات والتصنيفات",
  },
  {
    key: "manageCategories",
    label: "إدارة الأقسام والتصنيفات",
    description: "إنشاء الأقسام وفئاتها وتعديلها وحذفها.",
    group: "الكتالوج",
    scope: "إدارة المنتجات والتصنيفات",
  },
  {
    key: "viewGovernorates",
    label: "عرض المحافظات والتوصيل",
    description: "الاطلاع على المحافظات ورسوم التوصيل دون تعديلها.",
    group: "الكتالوج",
    scope: "المحافظات والتوصيل",
  },
  {
    key: "createGovernorates",
    label: "إضافة محافظات",
    description: "إضافة محافظة جديدة وتحديد رسوم التوصيل لها.",
    group: "الكتالوج",
    scope: "المحافظات والتوصيل",
  },
  {
    key: "updateGovernorates",
    label: "تعديل المحافظات والرسوم",
    description: "تعديل أسماء المحافظات ورسوم التوصيل وإظهارها أو إخفاؤها.",
    group: "الكتالوج",
    scope: "المحافظات والتوصيل",
  },
  {
    key: "deleteGovernorates",
    label: "حذف المحافظات",
    description: "حذف المحافظة غير المرتبطة بطلبات، أو إيقاف المرتبط منها.",
    group: "الكتالوج",
    scope: "المحافظات والتوصيل",
  },
  {
    key: "manageGovernorates",
    label: "إدارة المحافظات والتوصيل (وصول كامل)",
    description: "الوصول الكامل: عرض وإضافة وتعديل وإخفاء وحذف المحافظات.",
    group: "الكتالوج",
    scope: "المحافظات والتوصيل",
  },

  // ---------- المستخدمون ----------
  {
    key: "viewUsers",
    label: "عرض المستخدمين",
    description: "الاطلاع على حسابات العملاء والتجار والمساعدين.",
    group: "المستخدمون",
    scope: "إدارة المستخدمين",
  },
  {
    key: "manageUsers",
    label: "تعديل المستخدمين",
    description: "تعديل بيانات الحسابات وتعطيلها.",
    group: "المستخدمون",
    scope: "إدارة المستخدمين",
  },
  {
    key: "createUsers",
    label: "إنشاء الحسابات",
    description: "إنشاء حسابات للعملاء والتجار والمساعدين والكباتن.",
    group: "المستخدمون",
    scope: "إدارة المستخدمين",
  },
  {
    key: "manageMerchants",
    label: "إدارة التجار",
    description: "مراجعة طلبات التجار والموافقة عليها وإدارة عمولاتهم.",
    group: "المستخدمون",
    scope: "إدارة التجار",
  },

  // ---------- المحتوى والتخزين ----------
  {
    key: "manageBanners",
    label: "إدارة البنرات",
    description: "إضافة بنرات رئيسية وتعديلها وحذفها وترتيب صورها.",
    group: "المحتوى والتخزين",
    scope: "واجهة المتجر والإعلانات",
  },
  {
    key: "manageAds",
    label: "إدارة الإعلانات",
    description: "إضافة العروض والإعلانات المؤقتة وربطها بالمنتجات.",
    group: "المحتوى والتخزين",
    scope: "واجهة المتجر والإعلانات",
  },
  {
    key: "manageNewsTicker",
    label: "إدارة شريط الأخبار",
    description: "كتابة شريط الأخبار العلوي وربطه بمنتج أو إعلان.",
    group: "المحتوى والتخزين",
    scope: "واجهة المتجر والإعلانات",
  },
  {
    key: "manageBundles",
    label: "إدارة العروض الجماعية",
    description: "تجميع المنتجات في باقات وعروض مؤقتة وإدارتها.",
    group: "المحتوى والتخزين",
    scope: "واجهة المتجر والإعلانات",
  },
  {
    key: "manageStorage",
    label: "إدارة التخزين",
    description: "استعراض ملفات التخزين وتعديلها وحذفها.",
    group: "المحتوى والتخزين",
    scope: "صفحة التخزين",
  },

  // ---------- المالية والتقارير ----------
  {
    key: "viewReports",
    label: "عرض التقارير المالية",
    description: "الاطلاع على المبيعات والمرتجعات والمصروفات وصافي الربح.",
    group: "المالية والتقارير",
    scope: "النظام المحاسبي",
  },
  {
    key: "manageExpenses",
    label: "إدارة المصروفات",
    description: "إدخال المصروفات وتعديلها وحذفها.",
    group: "المالية والتقارير",
    scope: "النظام المحاسبي",
  },
  {
    key: "manageInvoices",
    label: "إدارة الفواتير",
    description: "توليد فواتير الطلبات وتصديرها.",
    group: "المالية والتقارير",
    scope: "النظام المحاسبي",
  },
  {
    key: "managePaymentAccounts",
    label: "إدارة الحسابات المالية",
    description: "إضافة المحافظ والحسابات البنكية وبيانات التحويل.",
    group: "المالية والتقارير",
    scope: "إعدادات الأدمن",
    sensitive: true,
  },

  // ---------- النظام ----------
  {
    key: "manageStaff",
    label: "إدارة الموظفين والصلاحيات",
    description: "منح الصلاحيات وسحبها من الموظفين والمساعدين.",
    group: "النظام",
    scope: "الصلاحيات والأدوار",
    sensitive: true,
  },
  {
    key: "manageSettings",
    label: "إعدادات النظام",
    description: "تعديل إعدادات المتجر العامة.",
    group: "النظام",
    scope: "إعدادات الأدمن",
    sensitive: true,
  },

  // ---------- الكباتن ----------
  {
    key: "viewCaptains",
    label: "عرض الكباتن",
    description: "الاطلاع على قائمة الكباتن وحالاتهم.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
  },
  {
    key: "viewCaptainStatus",
    label: "عرض حالة الكابتن",
    description: "الاطلاع على حالة الكابتن (متصل، غير متصل، مشغول).",
    group: "الكباتن",
    scope: "إدارة الكباتن",
  },
  {
    key: "assignCaptain",
    label: "تعيين طلب إلى كابتن",
    description: "تحويل طلب إلى كابتن توصيل محدد.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "selectCaptain",
    label: "اختيار كابتن محدد",
    description: "اختيار كابتن معين من قائمة الكباتن المتاحة.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "changeCaptain",
    label: "تغيير الكابتن المسند",
    description: "تغيير الكابتن المكلف بالطلب إلى كابتن آخر.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "cancelCaptainAssignment",
    label: "إلغاء تحويل الطلب للكابتن",
    description: "إلغاء تعيين الطلب للكابتن وإعادته للحالة السابقة.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "reassignCaptain",
    label: "إعادة تعيين الطلب إلى كابتن آخر",
    description: "إعادة تعيين طلب تم تسليمه أو فشل تسليمه إلى كابتن آخر.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "viewDeliveryFees",
    label: "رؤية رسوم التوصيل",
    description: "الاطلاع على رسوم التوصيل للطلبات.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
  },
  {
    key: "setDeliveryFee",
    label: "تحديد رسوم التوصيل",
    description: "تحديد مبلغ رسوم التوصيل للطلب عند التحويل.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "modifyDeliveryFee",
    label: "تعديل رسوم التوصيل",
    description: "تعديل مبلغ رسوم التوصيل بعد التحديد.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  {
    key: "collectDeliveryFee",
    label: "تحصيل رسوم التوصيل",
    description: "تسجيل تحصيل رسوم التوصيل من العميل.",
    group: "الكباتن",
    scope: "إدارة الكباتن",
    sensitive: true,
  },
  // كتالوج العمليات التفصيلية الجديد (المرحلة 2)
  ...PERMISSION_CATALOG_V2,
];

/** كل مفاتيح الصلاحيات */
export const PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);

/** الصلاحيات الافتراضية لمن يُمنح الوصول الكامل */
export const ALL_PERMISSIONS = [...PERMISSION_KEYS];

export function isValidPermission(key: string): boolean {
  return PERMISSION_KEYS.includes(key);
}

/** يقرأ الصلاحيات من حقل JSON المخزَّن، ويعيد مصفوفة نظيفة */
export function parsePermissions(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((k): k is string => typeof k === "string" && isValidPermission(k));
    }
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as any).permissions)) {
      return ((parsed as any).permissions as string[]).filter((k) =>
        isValidPermission(k),
      );
    }
  } catch {
    /* بيانات تالفة ⇒ لا صلاحيات */
  }
  return [];
}

/** يحوّل المصفوفة إلى JSON للتخزين */
export function serializePermissions(list: string[]): string {
  const unique = Array.from(new Set(list.filter(isValidPermission)));
  return JSON.stringify(unique);
}

/**
 * توافق عكسي: المفتاح التفصيلي الجديد يقبل الصلاحية الأب القديمة.
 * يمنع انقطاع عمليات الحذف لموظف يملك المفتاح القديم فقط.
 */
const LEGACY_PERMISSION_ALIASES: Record<string, string[]> = {
  "ads.banners.create": ["manageBanners"],
  "ads.banners.update": ["manageBanners"],
  "ads.banners.delete": ["manageBanners"],
  "ads.banners.toggle": ["manageBanners"],
  "ads.promos.create": ["manageAds"],
  "ads.promos.update": ["manageAds"],
  "ads.promos.delete": ["manageAds"],
  "ads.promos.toggle": ["manageAds"],
  "ads.bundles.create": ["manageBundles"],
  "ads.bundles.update": ["manageBundles"],
  "ads.bundles.delete": ["manageBundles"],
  "ads.bundles.toggle": ["manageBundles"],
  "ads.bundles.archive": ["manageBundles"],
  "storage.delete": ["manageStorage"],
};

export function hasPermission(list: string[], key: string): boolean {
  if (list.includes(key)) return true;
  return (LEGACY_PERMISSION_ALIASES[key] ?? []).some((alias) => list.includes(alias));
}

/** يجمع الصلاحيات حسب المجموعة للعرض */
export function groupPermissions(list?: string[]): Array<{
  group: string;
  items: Array<PermissionDefinition & { granted: boolean }>;
}> {
  const granted = new Set(list ?? []);
  return PERMISSION_GROUPS.map((group) => ({
    group,
    items: PERMISSION_CATALOG.filter((p) => p.group === group).map((p) => ({
      ...p,
      granted: granted.has(p.key),
    })),
  })).filter((g) => g.items.length > 0);
}

/** تسمية عربية مختصرة للصلاحية */
export function permissionLabel(key: string): string {
  return PERMISSION_CATALOG.find((p) => p.key === key)?.label ?? key;
}
