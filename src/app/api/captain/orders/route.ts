import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/admin-api";
import { REALTIME_EVENTS, triggerRealtime } from "@/lib/realtime-server";
import { sendNotificationToAdmins, sendNotificationToUser } from "@/lib/notifications";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { recordPaymentAccounting } from "@/lib/payment-accounting";

export const dynamic = "force-dynamic";

/** طلبات الكابتن فقط — بـ DTO يمنع وصول الأسعار والبيانات المالية. */
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["DELIVERY_AGENT"]);
  if (!guard.ok) return guard.response;

  const orders = await db.order.findMany({
    where: { deliveryAgentId: guard.user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      deliveryStatus: true,
      createdAt: true,
      address: true,
      governorate: true,
      phone: true,
      locationUrl: true,
      deliveryNote: true,
      deliveryFeePaid: true,
      deliveryFeeToCollect: true,
      deliveredAt: true,
      customer: { select: { name: true, phone: true } },
      items: {
        select: {
          quantity: true,
          product: { select: { nameAr: true, mainImage: true, sku: true } },
        },
      },
    },
  });

  return NextResponse.json({ orders });
}

/** تأكيد التسليم من الكابتن. */
export async function POST(req: NextRequest) {
  const guard = await requireRole(req, ["DELIVERY_AGENT"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!orderId) {
    return NextResponse.json({ error: "رقم الطلب مطلوب" }, { status: 400 });
  }

  const order = await db.order.findFirst({
    where: { id: orderId, deliveryAgentId: guard.user.id },
    select: {
      id: true,
      status: true,
      deliveryStatus: true,
      deliveryAssignedById: true,
      customerId: true,
      paymentMethod: true,
      paymentStatus: true,
      items: {
        select: {
          price: true,
          quantity: true,
          product: { select: { merchantId: true } },
        },
      },
    },
  });
  if (!order) {
    return NextResponse.json({ error: "الطلب غير مسند إليك" }, { status: 404 });
  }
  if (!["ASSIGNED", "PICKED_UP"].includes(order.deliveryStatus)) {
    return NextResponse.json(
      { error: "لا يمكن تسليم الطلب من حالته الحالية" },
      { status: 409 },
    );
  }

  const { updated, codSettled } = await db.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        deliveryStatus: "DELIVERED",
        deliveredAt: new Date(),
        status: "DELIVERED",
      },
      select: { id: true, deliveryStatus: true, deliveredAt: true, status: true },
    });

    // «الدفع عند التسليم» لا يُحتسب إلا هنا، عند تأكيد وصول الطلب.
    const codSettled =
      order.paymentMethod === "cod" &&
      order.paymentStatus !== "CONFIRMED" &&
      order.paymentStatus !== "REJECTED";
    if (codSettled) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "CONFIRMED",
          paymentConfirmedBy: guard.user.id,
          paymentConfirmedAt: new Date(),
        },
      });
      await recordPaymentAccounting(tx, { id: order.id, items: order.items }, guard.user.id);
    }

    return { updated, codSettled };
  });

  const shortId = order.id.slice(-8);
  await Promise.allSettled([
    sendNotificationToAdmins({
      title: "تم تسليم طلب",
      message: `الكابتن ${guard.user.name} أكد تسليم الطلب #${shortId}.`,
      type: "ORDER_DELIVERED",
      data: { orderId: order.id },
    }),
    ...(order.deliveryAssignedById
      ? [
          sendNotificationToUser({
            userId: order.deliveryAssignedById,
            title: "تم تسليم طلب",
            message: `تم تأكيد تسليم الطلب #${shortId}.`,
            type: "ORDER_DELIVERED",
            data: { orderId: order.id },
          }),
        ]
      : []),
    ...(codSettled
      ? [
          sendNotificationToUser({
            userId: order.customerId,
            title: "تم تأكيد الدفع عند التسليم ✅",
            message: `وصل طلبك #${shortId} وتم احتساب المبلغ.`,
            type: "PAYMENT_CONFIRMED",
            data: { orderId: order.id },
          }),
        ]
      : []),
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.ORDER_UPDATED, {
      orderId: order.id,
      action: "delivered",
    }),
    triggerRealtime(`user:${guard.user.id}`, REALTIME_EVENTS.ORDER_UPDATED, {
      orderId: order.id,
      action: "delivered",
    }),
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.DELIVERY_COMPLETED, {
      orderId: order.id,
      captainId: guard.user.id,
    }),
  ]);

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.DELIVERY_COMPLETED,
    targetType: "Order",
    targetId: order.id,
    metadata: {
      deliveryStatus: updated.deliveryStatus,
      deliveredAt: updated.deliveredAt,
      deliveryAssignedById: order.deliveryAssignedById,
    },
  });

  return NextResponse.json({ success: true, order: updated });
}
