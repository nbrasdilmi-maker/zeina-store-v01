import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export interface AuditEntry {
  actorId: string;
  actorName?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  result?: "SUCCESS" | "FAILURE";
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "secret",
  "apiKey",
  "authorization",
  "cookie",
  "accountNumber",
  "recipientName",
  "phone",
  "transferNumber",
  "paymentNote",
  "transferReceipt",
  "proofImage",
]);

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key)) {
        output[key] = "[redacted]";
      } else {
        output[key] = sanitize(item, depth + 1);
      }
    }
    return output;
  }
  return value;
}

/**
 * تسجيل حدث حساس. لا يفشل العملية الأصلية أبداً عند تعذّر الكتابة.
 */
export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId,
        actorName: entry.actorName ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        result: entry.result ?? "SUCCESS",
        metadata: entry.metadata
          ? (sanitize(entry.metadata) as Prisma.InputJsonValue)
          : undefined,
      },
    });
  } catch (error) {
    console.error("[audit] failed to write:", error);
  }
}

export const AUDIT_ACTIONS = {
  USER_CREATED: "USER_CREATED",
  USER_UPDATED: "USER_UPDATED",
  ROLE_CHANGED: "ROLE_CHANGED",
  STATUS_CHANGED: "STATUS_CHANGED",
  PERMISSION_CHANGED: "PERMISSION_CHANGED",
  CAPTAIN_ASSIGNED: "CAPTAIN_ASSIGNED",
  CAPTAIN_CHANGED: "CAPTAIN_CHANGED",
  CAPTAIN_CANCELLED: "CAPTAIN_CANCELLED",
  CAPTAIN_REASSIGNED: "CAPTAIN_REASSIGNED",
  DELIVERY_COMPLETED: "DELIVERY_COMPLETED",
  PAYMENT_CONFIRMED: "PAYMENT_CONFIRMED",
  PAYMENT_REJECTED: "PAYMENT_REJECTED",
  GOVERNORATE_CREATED: "GOVERNORATE_CREATED",
  GOVERNORATE_UPDATED: "GOVERNORATE_UPDATED",
  GOVERNORATE_DELETED: "GOVERNORATE_DELETED",
  FUNCTIONAL_ROLE_DISABLED: "FUNCTIONAL_ROLE_DISABLED",
  FUNCTIONAL_ROLE_ENABLED: "FUNCTIONAL_ROLE_ENABLED",
  ADVERTISEMENT_UPDATED: "ADVERTISEMENT_UPDATED",
  ADVERTISEMENT_DELETED: "ADVERTISEMENT_DELETED",
  BANNER_UPDATED: "BANNER_UPDATED",
  BANNER_DELETED: "BANNER_DELETED",
  BUNDLE_CREATED: "BUNDLE_CREATED",
  BUNDLE_UPDATED: "BUNDLE_UPDATED",
  BUNDLE_DELETED: "BUNDLE_DELETED",
  NEW_ARRIVALS_UPDATED: "NEW_ARRIVALS_UPDATED",
  PAYMENT_ACCOUNT_CREATED: "PAYMENT_ACCOUNT_CREATED",
  PAYMENT_ACCOUNT_UPDATED: "PAYMENT_ACCOUNT_UPDATED",
  PAYMENT_ACCOUNT_DELETED: "PAYMENT_ACCOUNT_DELETED",
  PAYMENT_TRANSFER_INFO_UPDATED: "PAYMENT_TRANSFER_INFO_UPDATED",
  ADMIN_EMAIL_CHANGED: "ADMIN_EMAIL_CHANGED",
  EXPENSE_CREATED: "EXPENSE_CREATED",
  EXPENSE_UPDATED: "EXPENSE_UPDATED",
  EXPENSE_DELETED: "EXPENSE_DELETED",
  INVOICE_DOWNLOADED: "INVOICE_DOWNLOADED",
  RETURN_RECORDED: "RETURN_RECORDED",
  RETURN_REFUNDED: "RETURN_REFUNDED",
} as const;
