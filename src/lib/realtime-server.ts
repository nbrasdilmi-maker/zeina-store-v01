/**
 * ⚡ بثّ الأحداث اللحظية من الخادم (Server → Clients)
 * يستخدم HTTP داخلي بسيط على خادم Socket.io (بدل Pusher).
 * - بدل `pusherServer.trigger(channel, event, data)`
 * - نُعيد `null` بأمان إذا لم يكن خادم اللحظية متاحاً (لا يكسر المتجر).
 */
import { createHmac } from "node:crypto";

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
    return response.ok;
  } catch (error) {
    // نتجاهل الفشل بهدوء (قد يكون خادم اللحظية لم يبدأ بعد)
    return false;
  }
}

/** تحديث عام للمتجر (منتجات/أقسام/بنرات) */
export async function broadcastStoreUpdate(payload: {
  type: "products" | "categories" | "banners" | "ads" | "all";
}) {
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

/** إشعار لحظي داخل محادثة */
