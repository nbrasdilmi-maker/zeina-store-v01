/**
 * ⚡ Web Push — إرسال إشعارات الأجهزة (VAPID) — داخلي بالكامل
 * - يحفظ الاشتراكات في قاعدة البيانات (PushSubscription).
 * - الإرسال يتم من الخادم عبر حزمة web-push (بدون خدمات خارجية).
 * - كل محاولة إرسال تُسجَّل بوضوح (نجاح/فشل/سبب/حذف اشتراك منتهٍ) لتشخيص
 *   مشكلة `sent:0` بدل الصمت. لا يُسجَّل عنوان الجهاز الكامل إطلاقاً.
 */
import webpush from "web-push";
import { createHash } from "crypto";
import { db } from "@/lib/db";

let configured = false;

/** حدّ حجم الحمولة الآمن (خدمات Push ترفض ما يتجاوز ~4KB). */
const MAX_PUSH_BODY_BYTES = 3800;

/** بادئة بصمة الجهاز للتسجيل — لا تكشف العنوان الكامل. */
function deviceTag(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 12);
}

/** M9: سقف زمني لكل إرسال كي لا يعلّق جهاز واحد باقي الإشعارات. */
const PUSH_TIMEOUT_MS = 8_000;

class PushTimeoutError extends Error {
  constructor() {
    super("push timeout");
    this.name = "PushTimeoutError";
  }
}

/** يسبق أي مهلة، ويُلغي المؤقت دائماً حتى لا يبقى مؤقت معلق. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PushTimeoutError()), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

/** خريطة حالة الفشل القادمة من خدمة Push إلى سبب مفهوم. */
function failureReason(status: number): string {
  if (status === 404 || status === 410) return "EXPIRED";
  if (status === 401 || status === 403) return "VAPID_REJECTED";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "PUSH_SERVICE_ERROR";
  if (status > 0) return `HTTP_${status}`;
  return "NETWORK";
}

/** تهيئة مفاتيح VAPID (مرة واحدة) */
function ensureConfigured(): boolean {
  if (configured) return true;

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@zeina-store.com";

  if (!publicKey || !privateKey) {
    console.warn(
      "⚠️ Web Push: مفاتيح VAPID غير مضبوطة (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)",
    );
    return false;
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
    return true;
  } catch (error) {
    console.error("❌ Web Push: فشل تهيئة VAPID:", error);
    return false;
  }
}

export interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  url?: string;
  tag?: string;
  data?: unknown;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  deleted: number;
  skipped: boolean;
  devices: number;
}

/** إرسال إشعار لكل الأجهزة المسجّلة (أو جهاز مستخدم معيّن) */
export async function sendPushToDevices(
  payload: PushPayload,
  options: { userId?: string | null } = {},
): Promise<PushSendResult> {
  const scope = options.userId ? `user:${options.userId}` : "all-users";

  if (!ensureConfigured()) {
    console.warn(`[WebPush] skipped scope=${scope} reason=VAPID_NOT_CONFIGURED`);
    return { sent: 0, failed: 0, deleted: 0, skipped: true, devices: 0 };
  }

  const subscriptions = await db.pushSubscription.findMany({
    where: options.userId ? { userId: options.userId } : undefined,
  });

  if (subscriptions.length === 0) {
    console.info(
      `[WebPush] skipped scope=${scope} reason=NO_SUBSCRIPTIONS devices=0`,
    );
    return { sent: 0, failed: 0, deleted: 0, skipped: false, devices: 0 };
  }

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/badge-96.png",
    image: payload.image,
    url: payload.url || "/",
    tag: payload.tag,
    data: payload.data,
  });

  const bodyBytes = Buffer.byteLength(body, "utf8");
  if (bodyBytes > MAX_PUSH_BODY_BYTES) {
    // لا نمنع الإرسال (قد تقبله بعض الخدمات) لكن نُنبّه لأن 413 محتمل.
    console.warn(
      `[WebPush] payload_large scope=${scope} bytes=${bodyBytes} safeLimit=${MAX_PUSH_BODY_BYTES}`,
    );
  }

  const startedAt = Date.now();
  let sent = 0;
  let failed = 0;
  let deleted = 0;
  const reasons = new Map<string, number>();

  await Promise.all(
    subscriptions.map(async (subscription) => {
      const device = deviceTag(subscription.endpoint);
      try {
        await withTimeout(
          webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.p256dh,
                auth: subscription.auth,
              },
            },
            body,
            { TTL: 60 * 60 * 24 * 7 },
          ),
          PUSH_TIMEOUT_MS,
        );
        sent += 1;
      } catch (error: any) {
        failed += 1;
        const status = Number(error?.statusCode) || 0;
        const reason =
          error instanceof PushTimeoutError ? "TIMEOUT" : failureReason(status);
        reasons.set(reason, (reasons.get(reason) ?? 0) + 1);

        console.warn(
          `[WebPush] failed scope=${scope} device=${device} userId=${subscription.userId ?? "none"} status=${status || "-"} reason=${reason}`,
        );

        // 404/410 ⇒ الاشتراك انتهى ⇒ نحذفه
        if (status === 404 || status === 410) {
          try {
            await db.pushSubscription.delete({ where: { id: subscription.id } });
            deleted += 1;
          } catch {
            console.warn(`[WebPush] cleanup_failed device=${device}`);
          }
        }
      }
    }),
  );

  const reasonsText =
    reasons.size > 0
      ? ` reasons=${Array.from(reasons.entries())
          .map(([reason, count]) => `${reason}:${count}`)
          .join(",")}`
      : "";

  const summary =
    `[WebPush] scope=${scope} devices=${subscriptions.length} sent=${sent} ` +
    `failed=${failed} deleted=${deleted} ms=${Date.now() - startedAt}${reasonsText}`;

  if (failed > 0 || sent === 0) {
    console.warn(summary);
  } else {
    console.info(summary);
  }

  return {
    sent,
    failed,
    deleted,
    skipped: false,
    devices: subscriptions.length,
  };
}
