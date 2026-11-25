/**
 * زينة ستور — عميل Web Push (جانب المتصفح)
 * AUD-1A-04: عند تسجيل الخروج أو تبديل الحساب يجب ألا يبقى اشتراك الحساب
 * السابق مرتبطاً بهذا الجهاز.
 *
 * المبادئ:
 * - نفكّ الربط على الخادم فقط (DELETE) ولا نُلغي اشتراك المتصفح
 *   (`subscription.unsubscribe`) حتى يبقى الإذن قائماً ويُعاد ربط الجهاز
 *   بالحساب التالي عند تسجيل الدخول.
 * - لا نحذف اشتراكات حسابات أخرى: الخادم يتحقق من الملكية ويرد 404 لغيره.
 * - لا نرمي أخطاء أبداً: الخروج يجب أن ينجح حتى لو تعذّر فك الربط.
 */

const UNLINK_TIMEOUT_MS = 3000;

/** اشتراك Push الحالي لهذا الجهاز (أو null) */
async function getDeviceSubscription(): Promise<PushSubscription | null> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return null;
  }
  if (!("serviceWorker" in navigator)) return null;
  if (typeof window.PushManager === "undefined") return null;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * فك ربط اشتراك هذا الجهاز بالحساب صاحب `token`.
 * True = لم يعد هناك ربط (نجح الحذف أو لم يكن هناك اشتراك/ربط).
 */
export async function unlinkDevicePushSubscription(
  _token?: string,
): Promise<boolean> {
  // SEC-GUIDE 1: المصادقة عبر كوكي HttpOnly — لا توكن في الترويسة.
  const subscription = await getDeviceSubscription();
  const endpoint = subscription?.endpoint || "";
  if (!endpoint) return true;

  try {
    // keepalive: يسمح بإكمال الطلب حتى لو أُعيد تحميل الصفحة فوراً.
    const response = await Promise.race([
      fetch("/api/web-push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ endpoint }),
        keepalive: true,
      }),
      new Promise<Response>((resolve) =>
        setTimeout(
          () => resolve(new Response(null, { status: 408 })),
          UNLINK_TIMEOUT_MS,
        ),
      ),
    ]);

    // 404 تعني "غير موجود/ليس ملكك" — لا نستطيع ولا نحاول حذف ملك غيرنا.
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}
