"use client";

/** وجه بطاقة الفئة/الماركة — هيكل رأسي واحد بهوية زينة (برتقالي على فحمي). */

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";

export interface ChromaCardFaceProps {
  href: string;
  title: string;
  meta: string;
  image?: string;
  /** يُعرض فقط عند غياب الصورة (ماركة بلا شعار). */
  letter?: string;
  actionLabel?: string;
}

export function ChromaCardFace({
  href,
  title,
  meta,
  image,
  letter,
  actionLabel = "تصفح",
}: ChromaCardFaceProps) {
  return (
    <Link
      href={href}
      className="group flex h-full w-full flex-col overflow-hidden rounded-[20px] border border-[#6E655E] bg-[#2A2623] shadow-[0_16px_40px_-28px_rgba(0,0,0,0.85)] transition-all duration-300 hover:-translate-y-1 hover:border-[#F06A3E] hover:shadow-[0_20px_50px_-24px_rgba(240,106,62,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F06A3E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F9F3E9]"
    >
      <span className="relative block h-24 w-full shrink-0 overflow-hidden bg-[#24211F] sm:h-28">
        {image ? (
          <OptimizedImage
            src={image}
            alt={title}
            fill
            sizes="(max-width: 639px) 33vw, 20vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : null}
        <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_22%,rgba(240,106,62,0.35),transparent_60%)]" />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#24211F]/80 via-transparent to-transparent" />
        <span className="pointer-events-none absolute inset-2 rounded-[14px] border border-[#F06A3E]/25" />
        {!image && letter ? (
          <span className="absolute inset-0 grid place-items-center text-4xl font-black text-[#F7F4F0]">
            {letter}
          </span>
        ) : null}
      </span>

      <span className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2.5 text-right">
        <span className="block truncate text-[13px] font-bold text-[#F7F4F0] transition-colors group-hover:text-[#F06A3E] md:text-sm">
          {title}
        </span>
        <span className="mt-1 block truncate text-[10px] text-[#B8A79B]">
          {meta}
        </span>
        <span className="mt-auto inline-flex items-center gap-1 pt-2 text-[10px] font-bold text-[#F06A3E]">
          {actionLabel}
          <ChevronLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5" />
        </span>
      </span>
    </Link>
  );
}

export default ChromaCardFace;
