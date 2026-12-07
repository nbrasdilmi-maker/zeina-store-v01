/**
 * زينة ستور — إشعارات الطلب: دفتر دائم (C2) مع رجوع آمن للسلوك القديم
 * ---------------------------------------------------------------------------
 * تُستدعى بعد حفظ الطلب بنجاح، دون انتظارها في رد العميل.
 * - تُكتب مهام الإشعار أولاً في جدول notification_jobs (Notify لكل مستلم +
 *   Email لكل مسؤول)، ثم يعالجها المعالج داخل نفس العملية مع Poller كل 60 ثانية.
 * - إعادة تشغيل الحاوية لا تُفقد المهام المعلقة: المعالج يعيد التقاطها.
 * - إن غاب الجدول (لم تُطبَّق الـmigration بعد في بيئة تطوير): رجوع مباشر
 *   للإرسال الفوري القديم كي لا يضيع أي إشعار.
 * - لا تُطبع بيانات العميل ولا عناوين البريد ولا أسرار — رقم الطلب المختصر فقط.
 */
import { db } from "@/lib/db";
import {
  sendNotificationToAdmins,
  sendNotificationToUser,
} from "@/lib/notifications";
import { sendAdminOrderNotification } from "@/lib/email";

export interface OrderNotificationPayload {
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  itemsCount: number;
  totalAmount: number;
  paymentMethod: string | null;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * G1: إعادة محاولة بريد كل مسؤول على حدة (حتى ٣ مرات).
 * `sendEmail` لا ترمي أبداً — النجاح يُقرأ من `success` فقط.
 */
async function sendAdminEmailWithRetry(
  shortId: string,
  input: Parameters<typeof sendAdminOrderNotification>[0],
): Promise<boolean> {
  const backoffMs = [2_000, 5_000];
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await sendAdminOrderNotification(input);
    if (result.success) return true;
    if (attempt < 3) {
      console.warn(`[ORDER-NOTIFY] email retry order=${shortId} attempt=${attempt + 1}/3`);
      await delay(backoffMs[attempt - 1]);
    } else {
      console.warn(`[ORDER-NOTIFY] email failed after retries order=${shortId}`);
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* C2: دفتر المهام — وصول محلي النوع كي لا نعتمد على generate مقفل   */
/* ------------------------------------------------------------------ */

interface JobRow {
  id: string;
  kind: string;
  orderId: string;
  userId: string | null;
  payload: string;
  status: string;
  attempts: number;
}

interface JobDelegate {
  createMany(args: { data: Array<Record<string, unknown>> }): Promise<unknown>;
  findMany(args: Record<string, unknown>): Promise<JobRow[]>;
  updateMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

function jobsDb(): JobDelegate {
  return (
    db as unknown as { notificationJob: JobDelegate }
  ).notificationJob;
}

const MAX_ATTEMPTS = 5;
let draining = false;
let workerStarted = false;

/** معالجة مهمة واحدة؛ true = نجحت، false = فشل يستحق إعادة المحاولة. */
async function processJob(job: JobRow): Promise<boolean> {
  const shortId = job.orderId.slice(-8);
  const payload = JSON.parse(job.payload) as Record<string, unknown>;

  if (job.kind === "notify") {
    const userId = job.userId ?? String(payload.userId ?? "");
    if (!userId) return false;
    const sent = await sendNotificationToUser({
      userId,
      type: (payload.type as never) ?? "ORDER_NEW",
      title: String(payload.title ?? ""),
      message: String(payload.message ?? ""),
      data: { orderId: job.orderId },
    });
    return sent !== null;
  }

  if (job.kind === "email") {
    return sendAdminEmailWithRetry(shortId, {
      orderId: shortId,
      customerName: String(payload.customerName ?? ""),
      customerPhone: String(payload.customerPhone ?? "—"),
      itemsCount: Number(payload.itemsCount ?? 0),
      total: Number(payload.totalAmount ?? 0),
      adminEmail: String(payload.adminEmail ?? ""),
      paymentMethod: (payload.paymentMethod as string | null) ?? null,
    });
  }

  void shortId;
  return false;
}

/** تصريف دفعة مهام معلقة — محمي من التشغيل المتزامن داخل العملية نفسها. */
export async function drainNotificationJobs(limit = 20): Promise<number> {
  if (draining) return 0;
  draining = true;
  let done = 0;
  try {
    const jobs = await jobsDb().findMany({
      where: {
        status: { in: ["PENDING", "PROCESSING"] },
        attempts: { lt: MAX_ATTEMPTS },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });

    for (const job of jobs) {
      const claim = await jobsDb().updateMany({
        where: {
          id: job.id,
          status: { in: ["PENDING", "PROCESSING"] },
        },
        data: {
          status: "PROCESSING",
          attempts: { increment: 1 },
        },
      });
      if (claim.count === 0) continue;

      const attempts = job.attempts + 1;
      try {
        const ok = await processJob(job);
        if (ok) {
          await jobsDb().updateMany({
            where: { id: job.id },
            data: { status: "DONE", lastError: null },
          });
          done += 1;
        } else {
          await jobsDb().updateMany({
            where: { id: job.id },
            data: {
              status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
              lastError: "notification send failed",
            },
          });
        }
      } catch (error) {
        await jobsDb()
          .updateMany({
            where: { id: job.id },
            data: {
              status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
              lastError: String((error as Error)?.message || error).slice(0, 300),
            },
          })
          .catch(() => undefined);
      }
    }
  } finally {
    draining = false;
  }
  return done;
}

/** Poller كسول: يبدأ مع أول طلب، ويستأنف المهام المعلقة بعد أي إعادة تشغيل. */
function ensureNotificationWorker(): void {
  if (workerStarted) return;
  workerStarted = true;
  const timer = setInterval(() => {
    void drainNotificationJobs().catch(() => undefined);
  }, 60_000);
  timer.unref?.();
  const kick = setTimeout(() => {
    void drainNotificationJobs().catch(() => undefined);
  }, 5_000);
  kick.unref?.();
}

async function createOrderJobs(payload: OrderNotificationPayload): Promise<number> {
  const admins = await db.user.findMany({
    where: { role: "ADMIN" },
    select: { id: true, email: true },
  });

  const rows: Array<Record<string, unknown>> = [];
  for (const admin of admins) {
    rows.push({
      kind: "notify",
      orderId: payload.orderId,
      userId: admin.id,
      payload: JSON.stringify({
        userId: admin.id,
        type: "ORDER_NEW",
        title: "طلب جديد! 🛍️",
        message: `تم استلام طلب جديد بقيمة ${payload.totalAmount.toLocaleString("en-US")} ر.ي من العميل: ${payload.customerName}`,
      }),
      status: "PENDING",
    });
    rows.push({
      kind: "email",
      orderId: payload.orderId,
      userId: admin.id,
      payload: JSON.stringify({
        adminEmail: admin.email,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone || "—",
        itemsCount: payload.itemsCount,
        totalAmount: payload.totalAmount,
        paymentMethod: payload.paymentMethod,
      }),
      status: "PENDING",
    });
  }
  rows.push({
    kind: "notify",
    orderId: payload.orderId,
    userId: payload.customerId,
    payload: JSON.stringify({
      userId: payload.customerId,
      type: "ORDER_NEW",
      title: "تم استلام طلبك بنجاح 🎉",
      message: `رقم طلبك هو #${payload.orderId.slice(-8)}. جاري مراجعته وتجهيزه، شكراً لتسوقك من زينة.`,
    }),
    status: "PENDING",
  });

  await jobsDb().createMany({ data: rows });
  return rows.length;
}

/** السلوك القديم الفوري — يُستخدم فقط عند غياب جدول المهام. */
async function dispatchInline(payload: OrderNotificationPayload): Promise<void> {
  const shortId = payload.orderId.slice(-8);
  const tasks: Promise<unknown>[] = [
    sendNotificationToAdmins({
      type: "ORDER_NEW",
      title: "طلب جديد! 🛍️",
      message: `تم استلام طلب جديد بقيمة ${payload.totalAmount.toLocaleString("en-US")} ر.ي من العميل: ${payload.customerName}`,
      data: { orderId: payload.orderId },
    }),
    // لا نبثّ store:updated هنا (L1): الطلب لا يغيّر الكتالوج.
    sendNotificationToUser({
      userId: payload.customerId,
      type: "ORDER_NEW",
      title: "تم استلام طلبك بنجاح 🎉",
      message: `رقم طلبك هو #${shortId}. جاري مراجعته وتجهيزه، شكراً لتسوقك من زينة.`,
      data: { orderId: payload.orderId },
    }),
    (async () => {
      const admins = await db.user.findMany({
        where: { role: "ADMIN" },
        select: { email: true },
      });
      await Promise.allSettled(
        admins.map((admin) =>
          sendAdminEmailWithRetry(shortId, {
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

export async function dispatchOrderNotifications(
  payload: OrderNotificationPayload,
): Promise<void> {
  const shortId = payload.orderId.slice(-8);
  ensureNotificationWorker();
  try {
    await createOrderJobs(payload);
    await drainNotificationJobs();
  } catch {
    // الجدول غير موجود بعد (تطوير قبل الـmigration) ⇒ لا نُسقط الإشعار.
    console.warn(`[ORDER-NOTIFY] jobs unavailable — inline fallback order=${shortId}`);
    await dispatchInline(payload);
  }
}
