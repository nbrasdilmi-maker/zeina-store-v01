import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { getUserEffectivePermissions } from "@/lib/effective-permissions";
import { REALTIME_EVENTS, triggerRealtime } from "@/lib/realtime-server";
import { sendNotificationToUser } from "@/lib/notifications";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

/** المساعدون الذين يحق لهم استلام الطلبات. */
export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, "manageOrders");
  if (!guard.ok) return guard.response;

  const agents = await db.user.findMany({
    where: { role: "AGENT", isActive: true },
    select: { id: true, name: true, email: true, phone: true, role: true },
    orderBy: { name: "asc" },
  });

  const eligible: typeof agents = [];
  for (const agent of agents) {
    const permissions = await getUserEffectivePermissions(agent.id, agent.role);
    if (permissions.includes("receiveOrders")) eligible.push(agent);
  }

  return NextResponse.json({ agents: eligible });
}

/** إسناد طلب إلى مساعد محدد — الحالة تبقى PENDING حتى يستلمها. */
export async function POST(req: NextRequest) {
  const guard = await requirePermission(req, "manageOrders");
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  const agentId = typeof body?.agentId === "string" ? body.agentId : "";
  if (!orderId || !agentId) {
    return NextResponse.json({ error: "الطلب والمساعد مطلوبان" }, { status: 400 });
  }

  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      preparedAt: true,
      assignedToAgentById: true,
    },
  });
  if (!order) return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
  if (["COMPLETED", "CANCELLED"].includes(order.status)) {
    return NextResponse.json({ error: "لا يمكن إسناد طلب منتهي" }, { status: 409 });
  }
  if (order.preparedAt) {
    return NextResponse.json({ error: "تم تجهيز الطلب بالفعل" }, { status: 409 });
  }

  const agent = await db.user.findFirst({
    where: { id: agentId, role: "AGENT", isActive: true },
    select: { id: true, name: true },
  });
  if (!agent) {
    return NextResponse.json({ error: "المساعد غير موجود أو غير نشط" }, { status: 400 });
  }
  const permissions = await getUserEffectivePermissions(agent.id, "AGENT");
  if (!permissions.includes("receiveOrders")) {
    return NextResponse.json({ error: "المساعد لا يملك صلاحية استلام الطلبات" }, { status: 403 });
  }

  const updated = await db.order.update({
    where: { id: orderId },
    data: {
      assignedToAgentById: guard.user.id, // للسجل والتدقيق فقط
      assignedToAgentAt: new Date(),
      // الملكية تُمنح فوراً للمساعد كي يرى الطلب في لوحته مباشرة
      // (كانت تُصفَّر إلى null فينتظر إشعاراً لا يستطيع استلامه).
      agentId,
      status: "PENDING",
    },
    select: {
      id: true,
      status: true,
      assignedToAgentById: true,
      assignedToAgentAt: true,
    },
  });

  await Promise.allSettled([
    triggerRealtime("role:ADMIN", REALTIME_EVENTS.ORDER_UPDATED, {
      orderId,
      action: "assigned_to_agent",
    }),
    triggerRealtime(`user:${agentId}`, REALTIME_EVENTS.ORDER_UPDATED, {
      orderId,
      action: "assigned_to_you",
    }),
    sendNotificationToUser({
      userId: agentId,
      title: "طلب مُسند إليك للتجهيز",
      message: `تم إسناد الطلب #${orderId.slice(-8)} إليك.`,
      type: "ORDER_NEW",
      data: { orderId },
    }),
  ]);

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.STATUS_CHANGED,
    targetType: "Order",
    targetId: orderId,
    metadata: { agentId, action: "assigned_to_agent" },
  });

  return NextResponse.json({ success: true, order: updated });
}
