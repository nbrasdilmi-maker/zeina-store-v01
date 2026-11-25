"use client";

import { useEffect } from "react";
import { readAnyUser } from "@/lib/client-session";

// دالة لتحويل المفتاح العام لصيغة يفهمها المتصفح
function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/** تفعيل الإشعارات: طلب إذن (عند اللزوم) + إنشاء الاشتراك + حفظه عند الخادم. */
export async function enablePushNotifications(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("Notification" in window) || !("PushManager" in window)) {
    return false;
  }
  const publicVapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicVapidKey) return false;

  const permission = Notification.permission === "granted"
    ? "granted"
    : await Notification.requestPermission();
  if (permission !== "granted") return false;

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    const existing = await registration.pushManager.getSubscription();
    const subscription = existing || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicVapidKey),
    });
    return await sendSubscription(subscription);
  } catch (error) {
    console.error("❌ فشل تفعيل الإشعارات:", error);
    return false;
  }
}

/**
 * تسجيل Service Worker + مزامنة اشتراك موجود فقط (بدون طلب إذن تلقائي).
 * طلب الإذن يتم عبر زر واضح من المستخدم.
 */
export function SWRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(async (registration) => {
        registration.update().catch(() => undefined);
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const existing = await registration.pushManager.getSubscription();
        if (existing) await sendSubscription(existing);
      })
      .catch((err) => console.error("❌ فشل تسجيل Service Worker:", err));
  }, []);

  return null;
}

async function sendSubscription(subscription: PushSubscription): Promise<boolean> {
  try {
    // SEC-008: الاشتراك مرتبط بحساب مسجّل — نتحقق من وجود مستخدم محلياً،
    // والمصادقة الفعلية تتم عبر كوكي HttpOnly (credentials: include).
    if (!readAnyUser()) return false;
    const response = await fetch("/api/web-push/subscribe", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      console.error("❌ فشل حفظ الاشتراك:", data?.error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("❌ خطأ في حفظ الاشتراك:", error);
    return false;
  }
}
