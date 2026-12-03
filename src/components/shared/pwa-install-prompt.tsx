"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "zeina_pwa_dismissed";

/** هل الجهاز جوال؟ (لمس + عرض صغير) */
function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = window.matchMedia("(max-width: 768px)").matches;
  const ua = navigator.userAgent || "";
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return (coarse && small) || mobileUa;
}

/** هل هو iOS (لا يدعم beforeinstallprompt)؟ */
function isIOS(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** هل التطبيق مثبَّت بالفعل؟ */
function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as any).standalone === true
  );
}

/**
 * زر تثبيت المتجر كتطبيق (PWA)
 * - يظهر على الجوال فقط (لا يظهر على الكمبيوتر).
 * - لا يظهر مرة أخرى بعد إغلاقه (يُحفظ الاختيار).
 * - على iOS: يعرض خطوات التثبيت اليدوية.
 */
export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isMobileDevice()) return; // الكمبيوتر: لا نعرض شيئاً
    if (isStandalone()) return; // مثبَّت مسبقاً
    if (localStorage.getItem(DISMISS_KEY) === "1") return;

    setIos(isIOS());

    const handler = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setShow(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setShow(false);
    setDeferredPrompt(null);
  };

  const install = async () => {
    if (!deferredPrompt) {
      dismiss();
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      localStorage.setItem(DISMISS_KEY, "1");
    }
    setShow(false);
    setDeferredPrompt(null);
  };

  if (!show) return null;

  return (
    <div className="fixed inset-x-3 bottom-20 z-40 md:inset-x-auto md:right-4 md:w-80">
      <div className="flex items-start gap-3 rounded-2xl border border-[#C9A962]/40 bg-[#FFF7F0]/95 p-3 shadow-xl backdrop-blur">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#C9A962] to-[#B8956E] text-white">
          {ios ? <Share className="h-5 w-5" /> : <Download className="h-5 w-5" />}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#3D3021]">ثبّت تطبيق زينة</p>
          {ios ? (
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#A69B8D]">
              اضغط زر المشاركة في المتصفح ثم اختر «إضافة إلى الشاشة الرئيسية»
            </p>
          ) : (
            <p className="mt-0.5 text-[11px] text-[#A69B8D]">
              وصول أسرع + إشعارات العروض الجديدة
            </p>
          )}
        </div>

        {!ios && (
          <Button
            onClick={install}
            size="sm"
            className="shrink-0 rounded-full bg-gradient-to-l from-[#C9A962] to-[#B8956E] px-4 py-1.5 text-xs font-bold text-white"
          >
            تثبيت
          </Button>
        )}

        <button
          type="button"
          aria-label="إخفاء"
          onClick={dismiss}
          className="shrink-0 text-[#A69B8D] transition-colors hover:text-[#3D3021]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
