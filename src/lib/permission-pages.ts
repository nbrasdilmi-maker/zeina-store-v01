/**
 * خريطة صفحات لوحة الأدمن وعملياتها.
 * القاعدة: منح أي عملية داخل صفحة يمنح دخول الصفحة تلقائياً (لا يُطلب إذن دخول منفصل).
 * الصفحات المجمّدة أو غير المنفذة لا تظهر في لوحة المساعد.
 */
export interface PermissionPage {
  id: string;
  label: string;
  description: string;
  operations: string[];
  adminOnly?: boolean;
  frozen?: boolean;
  hidden?: boolean;
}

export const PERMISSION_PAGES: PermissionPage[] = [
  {
    id: "overview",
    label: "نظرة عامة",
    description: "الصفحة الرئيسية والإحصائيات السريعة.",
    operations: ["overview.view"],
  },
  {
    id: "orders",
    label: "الطلبات",
    description: "استقبال الطلبات ومعالجة الدفع والتحويل للكباتن.",
    operations: [
      "orders.view", "receiveOrders", "manageOrders", "orders.rejectPayment",
      "confirmPayments", "transferOrders", "orders.assignAgent",
      "orders.assignCaptain", "assignCaptain", "orders.changeCaptain",
      "changeCaptain", "orders.cancelCaptain", "cancelCaptainAssignment",
      "orders.reassignCaptain", "reassignCaptain",
    ],
  },
  {
    id: "users",
    label: "المستخدمون",
    description: "إنشاء الحسابات وترقية العملاء وإدارة الحالات.",
    operations: [
      "viewUsers", "createUsers", "manageUsers",
      "users.promote", "users.demote", "users.resetPassword",
    ],
  },
  {
    id: "merchants",
    label: "التجار",
    description: "مراجعة طلبات التجار والموافقة أو الرفض.",
    operations: ["merchants.view", "manageMerchants", "merchants.approve", "merchants.reject"],
  },
  {
    id: "catalog",
    label: "الكتالوج",
    description: "الأقسام والماركات والمنتجات والنشر والحذف.",
    operations: [
      "catalog.view", "viewProducts", "manageProducts", "manageCategories",
      "catalog.brands.create", "catalog.brands.update", "catalog.brands.delete",
      "catalog.categories.create", "catalog.categories.update", "catalog.categories.delete",
      "catalog.products.create", "catalog.products.update", "catalog.products.delete",
      "catalog.products.feature",
    ],
  },
  {
    id: "shipping",
    label: "المحافظات والتوصيل",
    description: "المحافظات ورسوم التوصيل وإظهارها في الدفع.",
    operations: [
      "viewGovernorates", "createGovernorates", "updateGovernorates",
      "deleteGovernorates", "manageGovernorates",
    ],
  },
  {
    id: "ads",
    label: "الإعلانات",
    description: "البنرات والإعلانات وشريط الأخبار والعروض الجماعية.",
    operations: [
      "manageBanners", "manageAds", "manageNewsTicker", "manageBundles",
      "ads.banners.create", "ads.banners.update", "ads.banners.delete", "ads.banners.toggle", "ads.banners.reorder",
      "ads.promos.create", "ads.promos.update", "ads.promos.delete", "ads.promos.toggle",
      "ads.ticker.create", "ads.ticker.update", "ads.ticker.delete", "ads.ticker.toggle",
      "ads.bundles.create", "ads.bundles.update", "ads.bundles.delete", "ads.bundles.toggle", "ads.bundles.archive",
    ],
  },
  {
    id: "storage",
    label: "التخزين",
    description: "تصفح الملفات والحذف النهائي وسجل الحذف.",
    operations: ["storage.view", "manageStorage", "storage.delete"],
  },
  {
    id: "audit",
    label: "سجل التدقيق",
    description: "أحداث النظام للقراءة فقط.",
    operations: ["audit.view"],
  },
  {
    id: "staff",
    label: "الصلاحيات والأدوار",
    description: "منح الصلاحيات — للأدمن فقط.",
    operations: ["staff.manage", "manageStaff"],
    adminOnly: true,
  },
  {
    id: "sales",
    label: "المبيعات",
    description: "مجمّدة — مخصصة لنظام محاسبي خفيف لاحقاً.",
    operations: [],
    frozen: true,
  },
  {
    id: "accounting",
    label: "المحاسبة الخفيفة",
    description: "مخفية حتى بناء نظامها.",
    operations: [],
    hidden: true,
  },
];

/** الصفحات التي تظهر في لوحة المساعد حسب الصلاحيات الممنوحة */
export function getAllowedPages(permissions: string[]): string[] {
  const set = new Set(permissions);
  return PERMISSION_PAGES
    .filter((page) =>
      !page.frozen && !page.hidden && !page.adminOnly &&
      page.operations.some((key) => set.has(key))
    )
    .map((page) => page.id);
}
