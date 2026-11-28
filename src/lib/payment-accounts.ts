/**
 * حماية بيانات الدفع المالية.
 * - القيم الحساسة تُخزَّن مشفّرة داخل قاعدة البيانات.
 * - لا تُطبع هذه القيم في السجلات أبداً.
 * - واجهة العرض تُعيد الحقول المطلوبة للعميل فقط.
 */
import type { PaymentAccountType } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptData, encryptData } from "@/lib/security";

const SEAL_PREFIX = "enc:v1:";

/** تحويل قيمة إلى نص مشفّر قابل للتخزين. */
export function sealPaymentValue(value: string | null | undefined): string | null {
  if (!value) return null;
  return `${SEAL_PREFIX}${encryptData(value)}`;
}

/**
 * استعادة القيمة المشفّرة. النصوص القديمة غير المشفّرة تُعاد كما هي،
 * حتى لا تنكسر أي بيانات محفوظة قبل تفعيل التشفير.
 */
export function unsealPaymentValue(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith(SEAL_PREFIX)) return value;
  return decryptData(value.slice(SEAL_PREFIX.length));
}

export interface PaymentAccountRow {
  id: string;
  title: string;
  type: PaymentAccountType;
  accountNumber: string;
  accountName: string | null;
  bankName: string | null;
  instructions: string | null;
  isActive: boolean;
  order: number;
  iconUrl: string | null;
  recipientName: string | null;
  phone: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** الصيغة الآمنة التي تُرسل للمتصفح (إدارة أو دفع). */
export interface PublicPaymentAccount {
  id: string;
  title: string;
  type: PaymentAccountType;
  accountNumber: string;
  accountName: string | null;
  bankName: string | null;
  instructions: string | null;
  iconUrl: string | null;
  recipientName: string | null;
  phone: string | null;
  order: number;
}

export function toPublicPaymentAccount(
  row: PaymentAccountRow,
): PublicPaymentAccount {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    accountNumber: unsealPaymentValue(row.accountNumber) ?? "",
    accountName: unsealPaymentValue(row.accountName),
    bankName: row.bankName,
    instructions: unsealPaymentValue(row.instructions),
    iconUrl: row.iconUrl,
    recipientName: unsealPaymentValue(row.recipientName),
    phone: unsealPaymentValue(row.phone),
    order: row.order,
  };
}

/** رابط محلي آمن لصورة الأيقونة فقط. */
export function normalizeIconUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/uploads/") || trimmed.includes("..")) return null;
  return trimmed.slice(0, 500);
}

/**
 * الوصول إلى الجدول بشكل آمن من ناحية الأنواع:
 * حقول العرض أُضيفت بترحيل جديد وقد لا تكون موجودة في Client مولّد قديم.
 */
export const paymentAccountStore = db.paymentAccount as unknown as {
  findMany(args?: Record<string, unknown>): Promise<PaymentAccountRow[]>;
  findUnique(args: Record<string, unknown>): Promise<PaymentAccountRow | null>;
  create(args: Record<string, unknown>): Promise<PaymentAccountRow>;
  update(args: Record<string, unknown>): Promise<PaymentAccountRow>;
  delete(args: Record<string, unknown>): Promise<PaymentAccountRow>;
};
