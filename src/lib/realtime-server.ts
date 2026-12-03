/**
 * ⚡ بثّ الأحداث اللحظية من الخادم (Server → Clients)
 * يستخدم HTTP داخلي بسيط على خادم Socket.io (بدل Pusher).
 * - بدل `pusherServer.trigger(channel, event, data)`
 * - نُعيد `null` بأمان إذا لم يكن خادم اللحظية متاحاً (لا يكسر المتجر).
 */
import { createHmac } from "node:crypto";
import { invalidateCatalogCache } from "@/lib/cache";

const REALTIME_INTERNAL_URL =
  process.env.REALTIME_INTERNAL_URL || "http://realtime:3001";

// SEC-GUIDE 4: سر داخلي مشتق من JWT_SECRET — يطابق خادم realtime.
const REAL_TIME_SECRET = createHmac("sha256", process.env.JWT_SECRET || "missing-secret")
  .update("zeina-realtime-internal")
  .digest("hex");

/** أسماء الأحداث الموحّدة */
export const REALTIME_EVENTS = {
  STORE_UPDATED: "store:updated",
  NEW_NOTIFICATION: "user:notification",
  ORDER_UPDATED: "order:updated",
  USER_UPDATED: "user:updated",
  PERMISSION_CHANGED: "permission:changed",
  ROLE_CHANGED: "role:changed",
  CAPTAIN_ASSIGNED: "captain:assigned",
  CAPTAIN_REASSIGNED: "captain:reassigned",
  DELIVERY_COMPLETED: "delivery:completed",
} as const;

export interface RealtimeTriggerOptions {
  /** قائمة معرفات المستخدمين (قنوات user:<id>) */
  userIds?: string[];
  /** معرّف المحادثة */
}

/**
 * إطلاق حدث على قناة/قنوات محددة.
 * لا يرمي استثناءات أبداً — الفشل في البث لا يجب أن يُفشل العملية الأصلية.
 */
export async function triggerRealtime(
  channel: string,
  event: string,
  payload: unknown,
): Promise<boolean> {
  try {
    const response = await fetch(`${REALTIME_INTERNAL_URL}/emit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": REAL_TIME_SECRET,
      },
      body: JSON.stringify({ channel, event, payload }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      console.warn(
        `[realtime] فشل بث الحدث: ${response.status} على القناة ${channel}`,
      );
    }
    return response.ok;
  } catch (error) {
    // لا نُسكت الفشل بعد الآن: هو السبب الصامت لتأخر الإشعارات.
    console.warn(
      "[realtime] تعذّر الوصول لخادم البث:",
      error instanceof Error ? error.message : "خطأ غير معروف",
    );
    return false;
  }
}

/** تحديث عام للمتجر (منتجات/أقسام/بنرات) + إبطال كاش الكتالوج */
export async function broadcastStoreUpdate(payload: {
  type: "products" | "categories" | "banners" | "ads" | "all";
}) {
  // كل تعديل أدمن يبثّ حدثاً — نرفع جيل الكاش أولاً فتظهر النتيجة فوراً.
  // الفشل في الإبطال لا يُفشل التعديل ولا البث.
  try {
    await invalidateCatalogCache();
  } catch {
    // Fail-Open: الكاش ينتهي تلقائياً بـTTL حتى لو تعذّر الإبطال.
  }
  return triggerRealtime(
    "store:public",
    REALTIME_EVENTS.STORE_UPDATED,
    payload,
  );
}

/** إشعار لحظي لمستخدم واحد */
export async function pushNotificationToUser(
  userId: string,
  payload: { title: string; message: string; type?: string; data?: unknown },
) {
  return triggerRealtime(
    `user:${userId}`,
    REALTIME_EVENTS.NEW_NOTIFICATION,
    payload,
  );
}

/**
 * بث تغيير مستخدم/دور/حالة لقناة الإدارة فقط.
 * الحمولة وصفية فقط (لا بيانات حساسة).
 */
export async function broadcastUserUpdate(payload: {
  userId: string;
  action: "created" | "updated" | "role_changed" | "status_changed";
}) {
  return triggerRealtime("role:ADMIN", REALTIME_EVENTS.USER_UPDATED, payload);
}

/** تغيير صلاحية — للوحة الإدارة فقط، بالمعرفات دون قيم حساسة. */
export async function broadcastPermissionChanged(payload: {
  userId: string;
  changed: number;
}) {
  return triggerRealtime(
    "role:ADMIN",
    REALTIME_EVENTS.PERMISSION_CHANGED,
    payload,
  );
}

/** تغيير دور أساسي — للوحة الإدارة فقط. */
export async function broadcastRoleChanged(payload: {
  userId: string;
  role: string;
}) {
  return triggerRealtime("role:ADMIN", REALTIME_EVENTS.ROLE_CHANGED, payload);
}

/** إسناد/تغيير/إلغاء كابتن — للوحة الإدارة فقط. */
export async function broadcastCaptainEvent(payload: {
  orderId: string;
  action: "assigned" | "reassigned" | "canceled";
}) {
  const event =
    payload.action === "reassigned"
      ? REALTIME_EVENTS.CAPTAIN_REASSIGNED
      : REALTIME_EVENTS.CAPTAIN_ASSIGNED;
  return triggerRealtime("role:ADMIN", event, {
    orderId: payload.orderId,
    action: payload.action,
  });
}

/** اكتمال التسليم — للوحة الإدارة فقط. */
export async function broadcastDeliveryCompleted(payload: {
  orderId: string;
  captainId: string;
}) {
  return triggerRealtime("role:ADMIN", REALTIME_EVENTS.DELIVERY_COMPLETED, {
    orderId: payload.orderId,
    captainId: payload.captainId,
  });
}

/** إشعار لحظي داخل محادثة */
