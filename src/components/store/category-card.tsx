"use client";

import { motion, type Variants } from "framer-motion";
import { ChevronLeft, Sparkles } from "lucide-react";
import Link from "next/link";
import { OptimizedImage } from "@/components/ui/optimized-image";

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string;
  parentId?: string | null;
  productCount?: number;
  _count?: { products: number };
  children?: Array<unknown>;
}

/** بطاقة الفئة — تستقبل الفئة كـprops وتحسب الأرقام محلياً */
export function CategoryCard({
  category,
  variants,
}: {
  category: Category;
  variants?: Variants;
}) {
  const productCount =
    category.productCount ?? category._count?.products ?? 0;
  const childCount = category.children?.length || 0;

  return (
    <Link
      key={category.id}
      href={`/products?category=${category.slug}`}
      className="block h-full"
    >
      <motion.div
        variants={variants}
        whileHover={{ y: -4 }}
        className="group relative flex h-full items-center gap-3 overflow-hidden rounded-2xl border border-[#C9A962]/25 bg-[#1C1C1C] p-3 shadow-[0_16px_40px_-28px_rgba(0,0,0,0.8)] transition-all duration-300 hover:border-[#C9A962]/70 hover:shadow-[0_20px_50px_-24px_rgba(201,169,98,0.35)] md:gap-4 md:p-4"
      >
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-[#C9A962]/50 to-transparent" />
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white/5 ring-1 ring-[#C9A962]/30 md:h-14 md:w-14 md:rounded-2xl">
          <OptimizedImage
            src={
              category.image ||
              "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200"
            }
            alt={category.nameAr || category.name}
            fill
            sizes="56px"
            className="object-cover transition-transform duration-700 group-hover:scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1C1C1C]/60 to-transparent" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold text-[#F3E7CE] transition-colors group-hover:text-[#D6B36A] md:text-base">
            {category.nameAr || category.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-white/50 md:text-[11px]">
            <Sparkles className="h-3 w-3 shrink-0 text-[#C9A962]" />
            <span>{productCount} منتج</span>
            {childCount > 0 && (
              <>
                <span className="h-1 w-1 rounded-full bg-[#C9A962]/60" />
                <span>{childCount} فئات</span>
              </>
            )}
          </div>
        </div>

        <ChevronLeft className="h-4 w-4 shrink-0 text-[#C9A962] opacity-60 transition-all duration-300 group-hover:-translate-x-0.5 group-hover:opacity-100" />
      </motion.div>
    </Link>
  );
}
