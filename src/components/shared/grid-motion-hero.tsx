"use client";

import Link from "next/link";
import { Sparkles, ChevronLeft, ShoppingBag } from "lucide-react";
import GridMotion, { type GridMotionItem } from "./grid-motion";

/**
 * هيرو «شبكة الصور المتحركة» — بديل الهيرو الداكن.
 * يستقبل صور المنتجات من الصفحة؛ إن لم توجد يعرض شبكة فارغة بأمان.
 */
export default function GridMotionHero({
  images = [],
  hideContent = false,
}: {
  images?: GridMotionItem[];
  /** عند true تظهر الشبكة وحدها — المحتوى الثابت فوق الهيروين يتولاه السينمائي. */
  hideContent?: boolean;
}) {
  return (
    <section
      aria-label="عطور زينة — شبكة المنتجات"
      className="relative h-full w-full overflow-hidden bg-[#F9F3E9]"
    >
      <GridMotion
        items={images}
        rows={4}
        aspectRatio={1.35}
        gap={12}
        radius={16}
        angle={-11}
        tilt={0}
        speed={14}
        direction="alternate"
        parallax={0.45}
        spotlight={0.7}
        dim={0.18}
        fade={0}
        theme="light"
        tileColor="#F8F2E8"
        textColor="#3D3021"
        className="absolute inset-0"
      />

      {!hideContent && (
      <div className="relative z-10 flex h-full max-w-xl flex-col justify-center gap-5 px-6 text-right md:px-16 [text-shadow:0_1px_14px_rgba(249,243,233,0.95)]">
        <span className="w-fit rounded-full border border-[#C9A962]/50 bg-white/60 px-4 py-1.5 text-xs font-bold tracking-[0.18em] text-[#8B7355] backdrop-blur-sm">
          <Sparkles className="ml-1 inline h-3.5 w-3.5 text-[#F06A3E]" />
          من مجموعة زينة
        </span>

        <h1 className="text-4xl font-black leading-tight text-[#3D3021] md:text-6xl">
          كل عطر له حكاية
          <span className="mt-2 block text-[#F06A3E]">اختر حكايتك</span>
        </h1>

        <p className="max-w-md text-base leading-relaxed text-[#8B7355] md:text-lg">
          مختارات فاخرة من العطور ومستحضرات التجميل، بعناية تليق بذوقك، وتوصيل لكل المحافظات.
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Link
            href="/products"
            className="inline-flex items-center gap-2 rounded-full border border-[#F06A3E] bg-gradient-to-l from-[#F06A3E] to-[#c4472a] px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F06A3E]"
          >
            <ShoppingBag className="h-4 w-4" />
            تسوق الآن
          </Link>
          <Link
            href="/categories"
            className="inline-flex items-center gap-2 rounded-full border border-[#3D3021]/20 bg-white/70 px-6 py-3 text-sm font-bold text-[#3D3021] backdrop-blur-sm transition-colors hover:border-[#C9A962] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962]"
          >
            تصفح الأقسام
            <ChevronLeft className="h-4 w-4 text-[#F06A3E]" />
          </Link>
        </div>

        <p className="text-xs text-[#A69B8D]">
          عطور ومكياج وأكسسوارات فاخرة — توصيل لجميع المحافظات
        </p>
      </div>
      )}
    </section>
  );
}
