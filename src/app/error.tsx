"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw, ArrowRight } from "lucide-react";
import Link from "next/link";

/**
 * حدود أخطاء الصفحات — تمنع ظهور رسالة Next.js العامة
 * "This page couldn't load" وتستبدلها بواجهة عربية واضحة مع زر إعادة محاولة.
 * تُسجَّل تفاصيل الخطأ في console لتشخيص أي مشكلة لاحقة.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Zeina] حدود أخطاء الصفحة:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--z-bg,#F8F5F0)] p-6" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-[var(--z-border,#E4D9C8)] bg-[var(--z-surface,#fff)] p-8 text-center shadow-lg">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
          <AlertTriangle className="h-8 w-8 text-amber-600" />
        </div>
        <h1 className="mb-2 text-xl font-bold text-[var(--z-primary,#3D3021)]">
          تعذّر تحميل هذه الصفحة
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-[var(--z-text-muted,#7A6F63)]">
          حدث خطأ غير متوقع أثناء عرض الصفحة. يمكنك إعادة المحاولة أو العودة للرئيسية.
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={reset}
            className="flex items-center justify-center gap-2 rounded-lg bg-[var(--gold,#C9A962)] px-5 py-3 text-sm font-bold text-white transition hover:opacity-90"
          >
            <RefreshCw className="h-4 w-4" />
            إعادة المحاولة
          </button>
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-lg border border-[var(--z-border,#E4D9C8)] px-5 py-3 text-sm font-bold text-[var(--z-primary,#3D3021)] transition hover:bg-[var(--z-bg,#F8F5F0)]"
          >
            العودة للرئيسية
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
