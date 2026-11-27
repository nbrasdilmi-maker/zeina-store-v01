/**
 * زينة ستور — أسماء الأدوار المعتمدة في الواجهة.
 *
 * القيم التقنية في قاعدة البيانات تبقى كما هي (AGENT، DELIVERY_AGENT...)
 * وهذه الطبقة تُترجمها فقط إلى النص الذي يراه المستخدم.
 * قرار Composition: `AGENT = مساعد`، `DELIVERY_AGENT = كابتن`.
 */

export const ROLE_LABELS = {
  ADMIN: "مدير النظام",
  AGENT: "مساعد",
  MERCHANT: "تاجر",
  CUSTOMER: "عميل",
  GUEST: "زائر",
  DELIVERY_AGENT: "كابتن",
} as const;

export type TechnicalRole = keyof typeof ROLE_LABELS;

/** الاسم المعتمد ظاهرياً؛ يرجع القيمة التقنية نفسها إذا كان الدور غير معروف. */
export function roleLabel(role: string): string {
  return ROLE_LABELS[role as TechnicalRole] ?? role;
}
