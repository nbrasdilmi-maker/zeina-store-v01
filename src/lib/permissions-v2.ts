import type { PermissionDefinition } from "@/lib/permissions";

/**
 * كتالوج الصلاحيات التفصيلية الجديد (المرحلة 2).
 * كل عملية حقيقية داخل صفحات لوحة الأدمن لها مفتاح مستقل.
 * قاعدة الاشتقاق: منح أي مفتاح من صفحة يمنح دخول تلك الصفحة تلقائياً.
 * تُضاف هذه القائمة إلى الكتالوج الحالي توافقياً حتى اكتمال الهجرة.
 */
export const PERMISSION_CATALOG_V2: PermissionDefinition[] = [
    // ---------- نظرة عامة ----------
    { key: "overview.view", label: "عرض نظرة عامة", description: "الصفحة الرئيسية للوحة والإحصائيات السريعة.", group: "النظام", scope: "نظرة عامة" },

    // ---------- الطلبات (تفاصيل إضافية) ----------
    { key: "orders.view", label: "عرض الطلبات (جديد)", description: "فتح قائمة الطلبات وتفاصيلها.", group: "الطلبات والدفع", scope: "الطلبات" },
    { key: "orders.rejectPayment", label: "رفض إثبات الدفع", description: "رفض إثبات الحوالة مع تسجيل السبب.", group: "الطلبات والدفع", scope: "الطلبات" },
    { key: "orders.assignAgent", label: "إرسال الطلب إلى مساعد", description: "إسناد طلب إلى مساعد لمعالجته.", group: "الطلبات والدفع", scope: "تفاصيل الطلب" },
    { key: "orders.assignCaptain", label: "تعيين كابتن", description: "تحويل الطلب إلى كابتن توصيل.", group: "الطلبات والدفع", scope: "تفاصيل الطلب" },
    { key: "orders.changeCaptain", label: "تغيير الكابتن", description: "تعديل الكابتن المسند للطلب.", group: "الطلبات والدفع", scope: "تفاصيل الطلب" },
    { key: "orders.cancelCaptain", label: "إلغاء إسناد الكابتن", description: "إلغاء تعيين الكابتن وإعادة الطلب.", group: "الطلبات والدفع", scope: "تفاصيل الطلب" },
    { key: "orders.reassignCaptain", label: "إعادة تعيين كابتن", description: "إسناد طلب مسلّم أو فاشل لكابتن آخر.", group: "الطلبات والدفع", scope: "تفاصيل الطلب" },

    // ---------- المستخدمون ----------
    { key: "users.promote", label: "ترقية عميل إلى مساعد", description: "تحويل حساب عميل إلى مساعد مع الحفاظ على بياناته.", group: "المستخدمون", scope: "المستخدمون", sensitive: true },
    { key: "users.demote", label: "تحويل مساعد إلى عميل", description: "إعادة المساعد إلى دور العميل.", group: "المستخدمون", scope: "المستخدمون", sensitive: true },
    { key: "users.resetPassword", label: "إعادة تعيين كلمة مرور مستخدم", description: "إرسال رمز إعادة تعيين لمرة واحدة.", group: "المستخدمون", scope: "المستخدمون", sensitive: true },

    // ---------- التجار ----------
    { key: "merchants.view", label: "عرض التجار", description: "الاطلاع على طلبات التجار وتفاصيلها.", group: "المستخدمون", scope: "التجار" },
    { key: "merchants.approve", label: "الموافقة على التاجر", description: "اعتماد طلب التاجر وتفعيل حسابه.", group: "المستخدمون", scope: "التجار", sensitive: true },
    { key: "merchants.reject", label: "رفض التاجر", description: "رفض طلب التاجر.", group: "المستخدمون", scope: "التجار", sensitive: true },

    // ---------- الكتالوج ----------
    { key: "catalog.view", label: "عرض الكتالوج", description: "فتح صفحة الأقسام والمنتجات والماركات.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.brands.create", label: "إضافة ماركة", description: "إنشاء ماركة جديدة.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.brands.update", label: "تعديل ماركة", description: "تعديل بيانات الماركة.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.brands.delete", label: "حذف ماركة", description: "حذف ماركة غير مرتبطة بمنتجات.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.categories.create", label: "إضافة قسم", description: "إنشاء قسم أو قسم فرعي جديد.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.categories.update", label: "تعديل قسم", description: "تعديل اسم القسم وبياناته.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.categories.delete", label: "حذف قسم", description: "حذف قسم فارغ.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.products.create", label: "نشر منتج جديد", description: "إضافة منتج ونشره في المتجر.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.products.update", label: "تعديل منتج", description: "تعديل بيانات المنتج ومحتواه.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.products.delete", label: "حذف منتج", description: "حذف منتج من المتجر نهائياً.", group: "الكتالوج", scope: "الكتالوج" },
    { key: "catalog.products.feature", label: "تمييز منتج", description: "إضافة أو إزالة المنتج من المميزة.", group: "الكتالوج", scope: "الكتالوج" },

    // ---------- الإعلانات ----------
    { key: "ads.banners.create", label: "إضافة بنر", description: "إنشاء بنر رئيسي جديد.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.banners.update", label: "تعديل بنر", description: "تعديل البنر وترتيب صوره.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.banners.delete", label: "حذف بنر", description: "حذف بنر.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.banners.toggle", label: "تفعيل/إيقاف بنر", description: "إظهار أو إخفاء البنر.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.promos.create", label: "إضافة إعلان", description: "إنشاء إعلان ترويجي.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.promos.update", label: "تعديل إعلان", description: "تعديل الإعلان وربطه بمنتج.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.promos.delete", label: "حذف إعلان", description: "حذف إعلان ترويجي.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.promos.toggle", label: "تفعيل/إيقاف إعلان", description: "إظهار أو إخفاء الإعلان.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.ticker.create", label: "إضافة نص شريط الأخبار", description: "كتابة نص جديد في الشريط العلوي.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.ticker.update", label: "تعديل شريط الأخبار", description: "تعديل نص الشريط.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.ticker.delete", label: "حذف نص الشريط", description: "حذف نص من شريط الأخبار.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.ticker.toggle", label: "تفعيل/إيقاف نص الشريط", description: "إظهار أو إخفاء النص.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.bundles.create", label: "إنشاء عرض جماعي", description: "تجميع منتجات في باقة عرض.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.bundles.update", label: "تعديل عرض جماعي", description: "تعديل العرض ومنتجاته.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.bundles.delete", label: "حذف عرض جماعي", description: "حذف العرض الجماعي.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.bundles.toggle", label: "تفعيل/إيقاف عرض", description: "تغيير حالة العرض.", group: "المحتوى والتخزين", scope: "الإعلانات" },
    { key: "ads.bundles.archive", label: "أرشفة/استعادة عرض", description: "نقل العرض للمحفوظات أو استعادته.", group: "المحتوى والتخزين", scope: "الإعلانات" },

    // ---------- التخزين والتدقيق والنظام ----------
    { key: "storage.view", label: "عرض التخزين", description: "تصفح الملفات وسجل الحذف.", group: "المحتوى والتخزين", scope: "التخزين" },
    { key: "storage.delete", label: "حذف ملفات التخزين", description: "حذف نهائي للملفات المحددة.", group: "المحتوى والتخزين", scope: "التخزين", sensitive: true },
    { key: "audit.view", label: "عرض سجل التدقيق", description: "الاطلاع على أحداث النظام وتصفيتها.", group: "النظام", scope: "سجل التدقيق" },
    { key: "staff.manage", label: "إدارة الصلاحيات والأدوار", description: "منح الصلاحيات وسحبها — للأدمن فقط.", group: "النظام", scope: "الصلاحيات والأدوار", sensitive: true },

    // ---------- محاسبة خفيفة (مخفية حتى بناء نظامها) ----------
    { key: "accounting.expenses.view", label: "عرض المصروفات", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.expenses.create", label: "إضافة مصروف", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.expenses.update", label: "تعديل مصروف", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.expenses.delete", label: "حذف مصروف", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.invoices.view", label: "عرض الفواتير", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.invoices.create", label: "توليد فاتورة", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.invoices.export", label: "تصدير فاتورة", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.accounts.view", label: "عرض الحسابات المالية", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.accounts.manage", label: "إدارة الحسابات المالية", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)", sensitive: true },
    { key: "accounting.settings.view", label: "عرض إعدادات النظام", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)" },
    { key: "accounting.settings.manage", label: "تعديل إعدادات النظام", description: "مخصّص لنظام المحاسبة الخفيف — غير ظاهر حالياً.", group: "المالية والتقارير", scope: "المحاسبة (مجمّدة)", sensitive: true },
];
