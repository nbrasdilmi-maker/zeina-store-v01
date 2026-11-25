"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Loader2 } from "lucide-react";
import { readAnyUser } from "@/lib/client-session";
import { enablePushNotifications } from "@/components/shared/sw-registration";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";

type PushButtonState = "checking" | "hidden" | "needed" | "denied" | "working";

/** بصمة SHA-256 لعنوان الجهاز (Web Crypto متاح على localhost وHTTPS). */
async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return "";
  try {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(value),
    );
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return "";
  }
}

/** اشتراك المتصفح الحالي لهذا الجهاز (إن وُجد). */
async function getBrowserSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  try {
    const registration =
      (await navigator.serviceWorker.getRegistration("/sw.js")) ||
      (await navigator.serviceWorker.getRegistration());
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * زر تفعيل إشعارات الجهاز.
 * يظهر عندما لا يوجد اشتراك **لهذا الجهاز** للحساب الحالي، حتى لو كان إذن
 * المتصفح ممنوحاً أو كان للحساب أجهزة أخرى مسجّلة.
 */
export function PushEnableButton() {
  const [state, setState] = useState<PushButtonState>("checking");
  const toast = useLuxuryToast();

  useEffect(() => {
    let cancelled = false;

    const evaluate = async () => {
      if (!readAnyUser()) {
        if (!cancelled) setState("hidden");
        return;
      }
      if (
        !("serviceWorker" in navigator) ||
        !("Notification" in window) ||
        !("PushManager" in window)
      ) {
        if (!cancelled) setState("hidden");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied");
        return;
      }

      const browserSubscription = await getBrowserSubscription();
      if (cancelled) return;

      // هل هذا الجهاز نفسه محفوظ عند الخادم لهذا الحساب؟
      if (browserSubscription) {
        const fingerprint = await sha256Hex(browserSubscription.endpoint);
        if (fingerprint) {
          try {
            const response = await fetch(
              `/api/web-push/subscribe?h=${fingerprint}`,
              { credentials: "include", cache: "no-store" },
            );
            if (cancelled) return;
            if (response.status === 401) {
              setState("hidden");
              return;
            }
            if (response.ok) {
              const data = await response.json().catch(() => null);
              if (data?.subscribed === true) {
                setState("hidden");
                return;
              }
            }
          } catch {
            // تعذّر الفحص (شبكة) — نكمل إلى محاولة الحفظ الآمنة أدناه.
          }
        }
      }

      // الإذن ممنوح مسبقاً ⇒ نُعيد ربط الاشتراك الموجود بصمت (بدون نافذة إذن).
      if (Notification.permission === "granted") {
        if (!cancelled) setState("working");
        const saved = await enablePushNotifications();
        if (cancelled) return;
        setState(saved ? "hidden" : "needed");
        return;
      }

      if (!cancelled) setState("needed");
    };

    void evaluate();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "checking" || state === "hidden") return null;

  const enable = async () => {
    setState("working");
    const saved = await enablePushNotifications();
    if (saved) {
      setState("hidden");
      toast.success("تم تفعيل الإشعارات", "ستصلك التنبيهات على هذا الجهاز");
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "denied") {
      setState("denied");
      toast.error(
        "الإشعارات محظورة",
        "اسمح بها من إعدادات الموقع في المتصفح ثم أعد تحميل الصفحة",
      );
      return;
    }
    setState("needed");
    toast.error("تعذّر التفعيل", "تأكد من السماح للمتصفح بالإشعارات وحاول مجدداً");
  };

  if (state === "denied") {
    return (
      <button
        type="button"
        onClick={() =>
          toast.info(
            "الإشعارات محظورة",
            "اضغط أيقونة القفل بجانب عنوان الموقع واسمح بالإشعارات ثم أعد تحميل الصفحة.",
          )
        }
        className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 shadow-lg md:bottom-6 md:left-6"
      >
        <BellOff className="h-4 w-4" />
        الإشعارات محظورة
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void enable()}
      disabled={state === "working"}
      className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-full bg-[var(--brand-green,#002622)] px-4 py-2 text-sm text-white shadow-lg disabled:opacity-70 md:bottom-6 md:left-6"
    >
      {state === "working" ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <BellRing className="h-4 w-4" />
      )}
      {state === "working" ? "جارٍ التفعيل…" : "تفعيل الإشعارات"}
    </button>
  );
}
