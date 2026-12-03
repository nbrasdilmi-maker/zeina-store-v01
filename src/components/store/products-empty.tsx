"use client";

import { Sparkles } from "lucide-react";

/** رسائل الحالة الفارغة للمنتجات */
export function ProductsEmpty({ variant }: { variant: "no-products" | "no-groups" }) {
  if (variant === "no-groups") {
    return (
      <div className="py-20 text-center">
        <Sparkles className="mx-auto mb-4 h-16 w-16 text-[#C9A962]/50" />
        <p className="text-lg text-[#8B7355]">لا توجد مجموعات منتجات لعرضها حالياً</p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-[#EDE5DA] bg-[#FFF7F0]/70 px-6 py-16 text-center">
      <Sparkles className="mx-auto mb-4 h-16 w-16 text-[#C9A962]/50" />
      <h3 className="text-lg font-bold text-[#3D3021] md:text-xl">
        تشكيلتنا تتجدّد
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#8B7355] md:text-base">
        نُحضّر لكِ منتجات مختارة بعناية. عودي قريبًا لاكتشاف الجديد.
      </p>
    </div>
  );
}
