"use client";

import { useEffect } from "react";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import { AUTH_CHANGED_EVENT, readAnyUser } from "@/lib/client-session";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import {
  installNotificationSoundUnlock,
  playNotificationSound,
} from "@/lib/notification-sound";

/**
 * المستمع اللحظي العام — مُركّب في RootLayout ⇒ يعمل في كل صفحة وكل لوحة
 * ولكل الأدوار (ADMIN / AGENT / MERCHANT / CUSTOMER) بدون استثناء.
 * - قناة المتجر العامة: تحديثات المنتجات/الأقسام/البنرات.
 * - قناة المستخدم: إشعاراته الداخلية فور وصولها (لكل مستخدم مسجّل).
 */
export function RealtimeListener() {
  const toast = useLuxuryToast();

  useEffect(() => {
    // 1) قناة المتجر العامة — لكل الزوار والمستخدمين
    const unsubscribeStore = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      (data: any) => {
        if (data?.type) {
          window.dispatchEvent(
            new CustomEvent("zeina:store-updated", { detail: data }),
          );
        }
      },
    );

    // 2) قناة المستخدم — تُزامَن مع تسجيل الدخول/الخروج تلقائياً.
    //    لا تعتمد على إعادة تحميل الصفحة ⇒ تعمل بعد كل تغيير دور أو جلسة.
    let currentUserId = "";
    let unsubscribeUser: (() => void) | null = null;

    const syncUserChannel = () => {
      const id = readAnyUser()?.id || "";
      if (id === currentUserId) return;
      unsubscribeUser?.();
      currentUserId = id;
      if (!id) return;

      unsubscribeUser = subscribeToChannel(
        CHANNELS.user(id),
        "user:notification",
        (data: any) => {
          // إشعار مرئي فوري + صوت موحّد + حدث عام يُحدّث جرس الإشعارات في أي مكان.
          playNotificationSound();
          toast.info(data?.title || "إشعار جديد");
          window.dispatchEvent(
            new CustomEvent("zeina:notification", { detail: data }),
          );
        },
      );
    };

    syncUserChannel();

    // M3: أحداث بدل الاستطلاع كل 3 ثوانٍ.
    const onAuthChanged = () => syncUserChannel();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncUserChannel();
    };
    window.addEventListener("storage", syncUserChannel);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    document.addEventListener("visibilitychange", onVisible);

    // فحص احتياطي بطيء لأي كتابة مباشرة قديمة في localStorage.
    const syncTimer = setInterval(syncUserChannel, 30_000);

    return () => {
      unsubscribeStore();
      unsubscribeUser?.();
      clearInterval(syncTimer);
      window.removeEventListener("storage", syncUserChannel);
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [toast]);

  // تجهيز الصوت عند أول تفاعل من المستخدم (كل الصفحات وكل الأدوار).
  useEffect(() => installNotificationSoundUnlock(), []);

  // إشعار خارجي (Web Push) وصل والتطبيق مفتوح ⇒ Service Worker يرسل لنا
  // رسالة فنشغّل نفس صوت الإشعار الداخلي.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const onServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "zeina:push") playNotificationSound();
    };
    navigator.serviceWorker.addEventListener("message", onServiceWorkerMessage);
    return () =>
      navigator.serviceWorker.removeEventListener(
        "message",
        onServiceWorkerMessage,
      );
  }, []);

  return null;
}
