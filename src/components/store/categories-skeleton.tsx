"use client";

/** مربعات تحميل الفئات — ثابت بلا بيانات */
export function CategoriesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="h-[76px] animate-pulse rounded-2xl border border-[#EDE5DA] bg-[#FAF7F2]"
        />
      ))}
    </div>
  );
}
