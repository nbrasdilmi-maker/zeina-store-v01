"use client";

import { useEffect } from "react";
import { readAnyUser, refreshAccessToken } from "@/lib/client-session";

/**
 * SEC-029: تجديد صامت للمفتاح الصغير عند reopen الصفحة أو العودة إليها.
 * لا يخزّن أي توكن في المتصفح — الخادم يجدد الكوكي HttpOnly.
 */
export function SessionRefresher() {
  useEffect(() => {
    // لا نطلب تجديداً إذا لم يكن هناك مستخدم ⇒ لا ضجيج 401 في السجل.
    const renew = () => { if (readAnyUser()) void refreshAccessToken(); };
    renew();
    const onVisible = () => {
      if (document.visibilityState === "visible") renew();
    };
    window.addEventListener("focus", renew);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", renew);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // حماية من الصور المحذوفة: أي صورة غير موجودة تُستبدل بشعار المتجر
  // بدل ظهور أيقونة مكسورة أو كسر الصفحة.
  useEffect(() => {
    const onImageError = (event: Event) => {
      const img = event.target as HTMLImageElement | null;
      if (!img || img.tagName !== "IMG" || img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = "1";
      img.style.opacity = "0.6";
      img.src = "/zeina-logo-header.webp";
    };
    document.addEventListener("error", onImageError, true);
    return () => document.removeEventListener("error", onImageError, true);
  }, []);

  return null;
}
