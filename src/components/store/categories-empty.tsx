"use client";

import { LayoutGrid, ChevronLeft } from "lucide-react";
import Link from "next/link";

/** رسالة «الأقسام قادمة قريباً» — ثابتة بلا بيانات */
export function CategoriesEmpty() {
  return (
    <div className="rounded-3xl border border-[#EDE5DA] bg-[#FAF7F2] px-6 py-12 text-center">
      <LayoutGrid className="mx-auto mb-4 h-12 w-12 text-[#C9A962]/70" />
      <h3 className="text-lg font-bold text-[#3D3021] md:text-xl">
        الأقسام قادمة قريبًا
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#8B7355] md:text-base">
        نُجهّز لكِ تشكيلة جديدة بعناية. في الأثناء، يمكنك تصفح جميع
        منتجاتنا المتاحة.
      </p>
      <Link
        href="/products"
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-[#C9A962] to-[#B8956E] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:from-[#B8956E] hover:to-[#9A7B4F]"
      >
        تصفح المنتجات
        <ChevronLeft className="h-4 w-4" />
      </Link>
    </div>
  );
}
