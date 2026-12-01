/**
 * زينة ستور — إشعارات الطلب في الخلفية
 * ---------------------------------------------------------------------------
 * تُستدعى بعد حفظ الطلب بنجاح، دون انتظارها في رد العميل.
 * الهدف: لا يتأخر «تم إنشاء الطلب» بسبب SMTP أو Web Push أو خادم اللحظية.
 *
 * القواعد:
 * - كل المهمات مستقلة وتُنتظر عبر Promise.allSettled ⇒ فشل واحدة لا يلغي الباقي.
 * - لا تُطبع بيانات العميل ولا روابط ولا أسرار — فقط عدد الفاشلين ورقم الطلب المختصر.
 * - لا تكتب في قاعدة البيانات سوى ما تكتبه خدمات الإشعارات الموجودة أصلاً.
 */
import { db } from "@/lib/db";
import { sendNotificationToAdmins, sendNotificationToUser } from "@/lib/notifications";
import { sendAdminOrderNotification } from "@/lib/email";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export interface OrderNotificationPayload {
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  itemsCount: number;
  totalAmount: number;
  paymentMethod: string | null;
}

export async function dispatchOrderNotifications(
  payload: OrderNotificationPayload,
): Promise<void> {
  const shortId = payload.orderId.slice(-8);

  const tasks: Promise<unknown>[] = [
    // إشعار داخلي + لحظي + Web Push لكل مدراء المتجر.
    sendNotificationToAdmins({
      type: "ORDER_NEW",
      title: "طلب جديد! 🛍️",
      message: `تم استلام طلب جديد بقيمة ${payload.totalAmount.toLocaleString()} ر.ي من العميل: ${payload.customerName}`,
      data: { orderId: payload.orderId },
    }),

    // تحديث لوحة الإدارة لحظياً.
    broadcastStoreUpdate({ type: "all" }),

    // إشعار تأكيد للعميل.
    sendNotificationToUser({
      userId: payload.customerId,
      type: "ORDER_NEW",
      title: "تم استلام طلبك بنجاح 🎉",
      message: `رقم طلبك هو #${shortId}. جاري مراجعته وتجهيزه، شكراً لتسوقك من زينة.`,
      data: { orderId: payload.orderId },
    }),

    // بريد المدراء — يُجمَع في مهمة واحدة حتى لا ينتظر أحدٌ الآخر.
    (async () => {
      const admins = await db.user.findMany({
        where: { role: "ADMIN" },
        select: { email: true },
      });
      await Promise.all(
        admins.map((admin) =>
          sendAdminOrderNotification({
            orderId: shortId,
            customerName: payload.customerName,
            customerPhone: payload.customerPhone || "—",
            itemsCount: payload.itemsCount,
            total: payload.totalAmount,
            adminEmail: admin.email,
            paymentMethod: payload.paymentMethod,
          }),
        ),
      );
    })(),
  ];

  const results = await Promise.allSettled(tasks);
  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed > 0) {
    console.warn(`[ORDER-NOTIFY] order=${shortId} failed=${failed}/${tasks.length}`);
  }
}
