import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { sendNotificationToAdmins } from "@/lib/notifications";
import { sendAdminOrderNotification } from "@/lib/email";
import {
  checkRateLimit,
  decryptData,
  encryptData,
  logSecurityEvent,
} from "@/lib/security";

// إعادة إثبات الدفع (D13 المُعدَّل — قرار Phase 1A-final-verification):
// PATCH مخصّص لصاحبة الطلب فقط. يعدّل paymentDetails (بما فيه وسم reuploadedAt
// المولّد خادمياً) ويعيد paymentStatus من REJECTED إلى PENDING فقط، داخل
// تحديث ذرّي مشروط يمنع تزامن عمليتين على النسخة نفسها.
// لا يمكن للعميل تعديل status / agentId / totalAmount / paymentStatus أو أي
// حقل مالي آخر، ولا يمكنه تأكيد الدفع بنفسه.

const ALLOWED_FIELDS = ["proofImage", "transferNumber", "wallet"] as const;
const MAX_IMAGE_CHARS = 7_000_000;
const BLOCKED_ORDER_STATUSES = ["COMPLETED", "CANCELLED"] as const;

function isSafeProofImage(value: string): boolean {
  if (!value || value.length > MAX_IMAGE_CHARS) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (value.startsWith("https://")) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
    value,
  );
}

const proofSchema = z
  .object({
    orderId: z.string().min(1).max(64),
    proofImage: z
      .string()
      .max(MAX_IMAGE_CHARS)
      .optional()
      .refine((v) => v === undefined || isSafeProofImage(v), {
        message: "رابط إثبات غير صالح",
      }),
    transferNumber: z.string().max(100).optional(),
    wallet: z.enum(["jeib", "kash", "jawali"]).optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.proofImage !== undefined ||
      v.transferNumber !== undefined ||
      v.wallet !== undefined,
    { message: "لا يوجد إثبات لتحديثه" },
  );

function getClientIp(request: NextRequest): string {
  return getTrustedClientIp(request);
}

export async function PATCH(request: NextRequest) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") || undefined;

  const authUser = await verifyAuth(request);
  if (!authUser) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  if (authUser.role !== "CUSTOMER") {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }

  const rate = await checkRateLimit(
    `payment-proof:${authUser.id}`,
    10,
    60_000,
  );
  if (!rate.allowed) {
    logSecurityEvent({
      action: "PAYMENT_PROOF_RATE_LIMITED",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Too many payment proof updates",
    });
    return NextResponse.json(
      { error: "محاولات كثيرة، حاولي لاحقاً" },
      { status: 429 },
    );
  }

  let body: z.infer<typeof proofSchema>;
  try {
    body = proofSchema.parse(await request.json());
  } catch {
    // لا يُسجَّل الجسم: قد يحتوي بيانات حساسة.
    return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });
  }

  const outcome = await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: body.orderId },
      select: {
        id: true,
        customerId: true,
        status: true,
        paymentStatus: true,
        paymentDetails: true,
      },
    });

    if (!order || order.customerId !== authUser.id) {
      return { kind: "forbidden" } as const;
    }

    if (
      BLOCKED_ORDER_STATUSES.includes(
        order.status as (typeof BLOCKED_ORDER_STATUSES)[number],
      )
    ) {
      return { kind: "blocked" } as const;
    }

    // F-1: الإعادة مسموحة فقط بعد رفض الإدارة للإثبات السابق.
    if (order.paymentStatus !== "REJECTED") {
      return { kind: "not-rejected" } as const;
    }

    // F-2: فشل القراءة إيقاف صريح — لا كائن بديل ولا إعادة تشفير.
    let existing: Record<string, unknown> = {};
    if (order.paymentDetails) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(decryptData(order.paymentDetails));
      } catch {
        return { kind: "unreadable" } as const;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { kind: "unreadable" } as const;
      }
      existing = { ...(parsed as Record<string, unknown>) };
    }

    const merged: Record<string, unknown> = { ...existing };
    // بعد نجاح إعادة الإثبات يُزال سبب الرفض القديم، مع الحفاظ على بقية المفاتيح.
    delete merged.rejectionReason;
    delete merged.rejectedAt;
    for (const field of ALLOWED_FIELDS) {
      const value = body[field];
      if (value !== undefined) merged[field] = value;
    }
    // وسم يولّده الخادم وحده (لا يُقبل من العميل) ليظهر للإدارة عند المراجعة.
    merged.reuploadedAt = new Date().toISOString();

    const encryptedDetails = encryptData(JSON.stringify(merged));
    const resetPaymentStatus = order.paymentStatus === "REJECTED";

    // مقارنة ذرّية: لا تنجح العملية إلا إذا بقيت النسخة كما قرأناها.
    // هذا يمنع عمليتي إعادة إثبات متزامنتين من إفساد paymentDetails/status.
    const claimed = await tx.order.updateMany({
      where: {
        id: order.id,
        customerId: authUser.id,
        status: { notIn: [...BLOCKED_ORDER_STATUSES] },
        paymentDetails: order.paymentDetails,
        paymentStatus: "REJECTED" as const,
      },
      data: {
        paymentDetails: encryptedDetails,
        ...(resetPaymentStatus
          ? {
              paymentStatus: "PENDING" as const,
              paymentConfirmedBy: null,
              paymentConfirmedAt: null,
            }
          : {}),
      },
    });

    if (claimed.count !== 1) return { kind: "conflict" } as const;

    return {
      kind: "ok" as const,
      orderId: order.id,
      resetPaymentStatus,
    };
  });

  if (outcome.kind === "forbidden") {
    logSecurityEvent({
      action: "PAYMENT_PROOF_FORBIDDEN",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Order is not owned by the session user",
    });
    return NextResponse.json(
      { error: "غير مسموح لك بتعديل هذا الطلب" },
      { status: 403 },
    );
  }

  if (outcome.kind === "blocked") {
    logSecurityEvent({
      action: "PAYMENT_PROOF_BLOCKED_STATUS",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Order status does not allow re-upload",
    });
    return NextResponse.json(
      { error: "لا يمكن إعادة إثبات الدفع لهذا الطلب" },
      { status: 409 },
    );
  }

  if (outcome.kind === "not-rejected") {
    logSecurityEvent({
      action: "PAYMENT_PROOF_NOT_REJECTED",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Payment status is not REJECTED",
    });
    return NextResponse.json(
      { error: "يمكن إعادة إثبات الدفع فقط إذا كان الإثبات مرفوضاً" },
      { status: 409 },
    );
  }

  if (outcome.kind === "unreadable") {
    logSecurityEvent({
      action: "PAYMENT_PROOF_UNREADABLE_DETAILS",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Could not read existing payment details; no update performed",
    });
    return NextResponse.json(
      { error: "تعذر قراءة بيانات الدفع لهذا الطلب" },
      { status: 422 },
    );
  }

  if (outcome.kind === "conflict") {
    logSecurityEvent({
      action: "PAYMENT_PROOF_CONFLICT",
      userId: authUser.id,
      ip,
      userAgent,
      status: "FAILURE",
      details: "Concurrent modification detected",
    });
    return NextResponse.json(
      { error: "تعذّر تحديث الإثبات، حاولي مجدداً" },
      { status: 409 },
    );
  }

  logSecurityEvent({
    action: "PAYMENT_PROOF_UPDATED",
    userId: authUser.id,
    ip,
    userAgent,
    status: "SUCCESS",
    details: `Updated fields: ${ALLOWED_FIELDS.filter((f) => body[f] !== undefined).join(",")}; statusReset=${outcome.resetPaymentStatus}`,
  });

  // إشعار فوري للمدير عند رفع إثبات تحويل جديد (بريد + لحظي + جوال).
  try {
    const [order, admins] = await Promise.all([
      db.order.findUnique({
        where: { id: outcome.orderId },
        select: {
          totalAmount: true,
          phone: true,
          paymentMethod: true,
          customer: { select: { name: true } },
          _count: { select: { items: true } },
        },
      }),
      db.user.findMany({
        where: { role: "ADMIN", isActive: true },
        select: { id: true, email: true },
      }),
    ]);

    await sendNotificationToAdmins({
      type: "PAYMENT_SUBMITTED",
      title: "إثبات تحويل جديد",
      message: `تم رفع إثبات تحويل للطلب #${outcome.orderId} — يرجى المراجعة`,
      data: { url: `/dashboard?order=${outcome.orderId}`, orderId: outcome.orderId },
    });

    for (const admin of admins) {
      await sendAdminOrderNotification({
        orderId: outcome.orderId,
        customerName: order?.customer.name || "عميل",
        customerPhone: order?.phone || "",
        itemsCount: order?._count.items || 0,
        total: order?.totalAmount || 0,
        adminEmail: admin.email,
        paymentMethod: order?.paymentMethod,
      });
    }
  } catch (error) {
    // الإشعار لا يجب أن يُفشل تحديث الطلب.
    console.error("Payment proof notification failed:", error);
  }

  return NextResponse.json({
    success: true,
    orderId: outcome.orderId,
    paymentStatusReset: outcome.resetPaymentStatus,
  });
}
