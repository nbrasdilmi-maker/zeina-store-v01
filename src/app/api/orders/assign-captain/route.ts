import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { getUserEffectivePermissions } from "@/lib/effective-permissions";
import { REALTIME_EVENTS, triggerRealtime } from "@/lib/realtime-server";
import { sendNotificationToUser } from "@/lib/notifications";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

type CaptainAction = "assign" | "change" | "cancel" | "reassign";

const PERMISSION_FOR_ACTION: Record<CaptainAction, string> = {
  assign: "assignCaptain",
  change: "changeCaptain",
  cancel: "cancelCaptainAssignment",
  reassign: "reassignCaptain",
};

const ALLOWED_FROM: Record<CaptainAction, string[]> = {
  assign: ["NONE"],
  change: ["ASSIGNED", "PICKED_UP"],
  cancel: ["ASSIGNED", "PICKED_UP"],
  reassign: ["DELIVERED", "FAILED"],
};

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = (body?.action ?? "assign") as CaptainAction;
  if (!PERMISSION_FOR_ACTION[action]) {
    return NextResponse.json({ error: "إجراء غير صالح" }, { status: 400 });
  }

  const auth = await verifyAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!orderId) {
    return NextResponse.json({ error: "رقم الطلب مطلوب" }, { status: 400 });
  }

  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      deliveryStatus: true,
      deliveryAgentId: true,
      deliveryFeePaid: true,
      deliveryFeeToCollect: true,
      agentId: true,
      preparedById: true,
    },
  });
  if (!order) {
    return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
  }

  const permissions = await getUserEffectivePermissions(auth.id, auth.role);
  const actor = { id: auth.id, name: auth.name, role: auth.role, email: auth.email };
  const isAdmin = auth.role === "ADMIN";
  const hasPermission = permissions.includes(PERMISSION_FOR_ACTION[action]);
  const isPreparer =
    auth.role === "AGENT" &&
    (order.preparedById === auth.id || order.agentId === auth.id);
  if (!isAdmin && !hasPermission && !isPreparer) {
    return NextResponse.json({ error: "لا تملك صلاحية هذا الإجراء" }, { status: 403 });
  }
  if (!ALLOWED_FROM[action].includes(order.deliveryStatus)) {
    return NextResponse.json(
      { error: "حالة الطلب لا تسمح بهذا الإجراء" },
      { status: 409 },
    );
  }

  const captainId =
    action === "cancel" ? null : typeof body?.captainId === "string" ? body.captainId : "";

  if (action !== "cancel") {
    if (!captainId) {
      return NextResponse.json({ error: "الكابتن مطلوب" }, { status: 400 });
    }
    const captain = await db.user.findFirst({
      where: { id: captainId, role: "DELIVERY_AGENT", isActive: true },
      select: { id: true, name: true },
    });
    if (!captain) {
      return NextResponse.json(
        { error: "الكابتن غير موجود أو غير نشط" },
        { status: 400 },
      );
    }
  }

  const deliveryFeePaid = Boolean(body?.deliveryFeePaid);
  const rawFee = Number(body?.deliveryFeeToCollect);
  const deliveryFeeToCollect =
    !deliveryFeePaid && Number.isFinite(rawFee) && rawFee > 0 ? rawFee : 0;

  const previousCaptainId = order.deliveryAgentId;

  const updated = await db.order.update({
    where: { id: orderId },
    data:
      action === "cancel"
        ? {
            deliveryAgentId: null,
            deliveryStatus: "NONE",
            deliveryAssignedById: null,
            deliveryAssignedAt: null,
            deliveryFeeToCollect: 0,
          }
        : {
            deliveryAgentId: captainId,
            deliveryStatus: "ASSIGNED",
            deliveryAssignedById: actor.id,
            deliveryAssignedAt: new Date(),
            deliveryFeePaid,
            deliveryFeeToCollect,
          },
    select: {
      id: true,
      deliveryStatus: true,
      deliveryAgentId: true,
      deliveryAssignedAt: true,
      deliveryFeePaid: true,
      deliveryFeeToCollect: true,
    },
  });

  if (captainId) {
    await Promise.allSettled([
      triggerRealtime(`user:${captainId}`, REALTIME_EVENTS.ORDER_UPDATED, {
        orderId: updated.id,
        action,
      }),
      sendNotificationToUser({
        userId: captainId,
        title: "طلب جديد مُسند إليك",
        message: `تم إسناد الطلب #${orderId.slice(-8)} إليك.`,
        type: "ORDER_NEW",
        data: { orderId, action },
      }),
    ]);
  }

  if (previousCaptainId && previousCaptainId !== captainId) {
    await triggerRealtime(
      `user:${previousCaptainId}`,
      REALTIME_EVENTS.ORDER_UPDATED,
      { orderId: updated.id, action: "removed" },
    );
  }

  await Promise.allSettled([
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.ORDER_UPDATED, {
      orderId: updated.id,
      action,
    }),
    triggerRealtime(
      "role:ADMIN",
      action === "reassign" || action === "change"
        ? REALTIME_EVENTS.CAPTAIN_REASSIGNED
        : REALTIME_EVENTS.CAPTAIN_ASSIGNED,
      { orderId: updated.id, captainId },
    ),
    ...(captainId
      ? [
          triggerRealtime(
            `user:${captainId}`,
            action === "reassign" || action === "change"
              ? REALTIME_EVENTS.CAPTAIN_REASSIGNED
              : REALTIME_EVENTS.CAPTAIN_ASSIGNED,
            { orderId: updated.id },
          ),
        ]
      : []),
  ]);

  const auditAction =
    action === "cancel"
      ? AUDIT_ACTIONS.CAPTAIN_CANCELLED
      : action === "change"
        ? AUDIT_ACTIONS.CAPTAIN_CHANGED
        : action === "reassign"
          ? AUDIT_ACTIONS.CAPTAIN_REASSIGNED
          : AUDIT_ACTIONS.CAPTAIN_ASSIGNED;

  await logAudit({
    actorId: actor.id,
    actorName: actor.name,
    action: auditAction,
    targetType: "Order",
    targetId: orderId,
    metadata: {
      captainId,
      previousCaptainId,
      deliveryFeePaid,
      deliveryFeeToCollect,
      deliveryStatus: updated.deliveryStatus,
    },
  });

  return NextResponse.json({ success: true, order: updated });
}
