import { db } from "./db";
import { NotificationType } from "@prisma/client";
import { pushNotificationToUser } from "@/lib/realtime-server";
import { sendPushToDevices } from "@/lib/web-push";

/**
 * إرسال إشعار خارجي (Web Push) — يُنفَّذ عبر خادم Web Push الداخلي عند توفر مفاتيح VAPID.
 * الإشعارات تُخزَّن في قاعدة البيانات دائماً وتُبثّ لحظياً عبر Socket.io.
 */
async function triggerWebPush(
  userId: string,
  title: string,
  message: string,
  type: NotificationType,
  data?: any,
) {
  try {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000");

    // الإشعار محفوظ في DB ويصل لحظياً + يُرسل لأجهزة المستخدم عبر Web Push.
    const push = await sendPushToDevices({
      title,
      body: message,
      url: data && typeof data === "object" && "url" in data
        ? String((data as { url?: unknown }).url || "/")
        : "/",
      tag: type,
      data: data ?? null,
    }, { userId });
    if (push.sent > 0) {
      console.log(`[Notification] Web Push أُرسل لـ${push.sent} جهاز للمستخدم ${userId}`);
    }
  } catch (err) {
    console.error("⚠️ فشل إرسال الإشعار:", err);
  }
}

export async function sendNotificationToUser({
  userId,
  type,
  title,
  message,
  data,
}: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: any;
}) {
  try {
    // 1. حفظ الإشعار في قاعدة البيانات
    const notification = await db.notification.create({
      data: {
        userId,
        type,
        title,
        message,
        data: data ? JSON.stringify(data) : null,
      },
    });

    // 2. بثّ الإشعار لحظياً للمستخدم (Socket.io داخلي) + محاولة Web Push
    await pushNotificationToUser(userId, {
      title,
      message,
      type,
      data: data ?? null,
    });

    await triggerWebPush(userId, title, message, type, data);

    return notification;
  } catch (error) {
    console.error("❌ خطأ في إرسال الإشعار للمستخدم:", error);
    return null;
  }
}

export async function sendNotificationToAdmins({
  type,
  title,
  message,
  data,
}: {
  type: NotificationType;
  title: string;
  message: string;
  data?: any;
}) {
  try {
    const admins = await db.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (admins.length === 0) return;

    const promises = admins.map((admin) =>
      sendNotificationToUser({
        userId: admin.id,
        type,
        title,
        message,
        data,
      }),
    );

    await Promise.all(promises);
  } catch (error) {
    console.error("❌ خطأ في إرسال الإشعارات للإدارة:", error);
  }
}
