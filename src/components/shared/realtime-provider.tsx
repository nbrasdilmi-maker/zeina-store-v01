"use client";

import { useEffect } from "react";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

/**
 * ⚡ مزوّد اللحظية العام للمتجر
 * يُركَّب مرة واحدة في الـ layout، فيصل الحدث لكل الصفحات والمكونات.
 *
 * الاستخدام في أي صفحة/مكوّن:
 *   useEffect(() => {
 *     const handler = (e: Event) => refresh();
 *     window.addEventListener("zeina:store-updated", handler);
 *     return () => window.removeEventListener("zeina:store-updated", handler);
 *   }, [refresh]);
 */
export const STORE_UPDATED_EVENT = "zeina:store-updated";

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const notify = (detail: unknown) => {
      window.dispatchEvent(
        new CustomEvent(STORE_UPDATED_EVENT, { detail }),
      );
    };

    // تحديثات الكتالوج (منتجات · أقسام · بنرات · إعلانات)
    const unsubscribeStore = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      (payload) => notify(payload),
    );

    // إشعارات المستخدم (طلبات · رسائل · تنبيهات)
    const unsubscribeUser = subscribeToChannel(
      CHANNELS.user("me"),
      "user:notification",
      (payload) => notify({ scope: "user", payload }),
    );

    return () => {
      unsubscribeStore();
      unsubscribeUser();
    };
  }, []);

  return <>{children}</>;
}
