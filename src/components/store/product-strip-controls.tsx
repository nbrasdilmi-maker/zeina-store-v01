"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

/** أسهم تمرير شريط المنتجات + شريط التقدّم — كل الحركة تُمرَّر كـprops */
export function ProductStripControls({
  count,
  onPrev,
  onNext,
  progressRef,
}: {
  count: number;
  onPrev: () => void;
  onNext: () => void;
  progressRef: (el: HTMLDivElement | null) => void;
}) {
  if (count <= 2) return null;

  return (
    <>
      <button
        type="button"
        aria-label="السابق"
        onClick={onPrev}
        className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#FFF7F0]/95 text-[#3D3021] shadow-lg transition hover:bg-[#C9A962] hover:text-white md:flex"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="التالي"
        onClick={onNext}
        className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#FFF7F0]/95 text-[#3D3021] shadow-lg transition hover:bg-[#C9A962] hover:text-white md:flex"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <div className="mx-6 mb-4 h-1 rounded-full bg-[#F1E9DC]">
        <div
          ref={progressRef}
          className="h-1 rounded-full bg-gradient-to-l from-[#C9A962] to-[#B8956E] transition-all duration-300"
          style={{ width: "8%" }}
        />
      </div>
    </>
  );
}
