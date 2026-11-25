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
        className="group relative flex h-full items-center gap-3 overflow-hidden rounded-2xl border border-[#EDE5DA] bg-white p-3 shadow-sm transition-all duration-300 hover:border-[#C9A962]/60 hover:shadow-xl md:gap-4 md:p-4"
      >
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2] ring-1 ring-[#C9A962]/25 md:h-14 md:w-14 md:rounded-2xl">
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
          <div className="absolute inset-0 bg-gradient-to-t from-[#3D3021]/25 to-transparent" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold text-[#3D3021] transition-colors group-hover:text-[#8B7355] md:text-base">
            {category.nameAr || category.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#A69B8D] md:text-[11px]">
            <Sparkles className="h-3 w-3 shrink-0 text-[#C9A962]" />
            <span>{productCount} منتج</span>
            {childCount > 0 && (
              <>
                <span className="h-1 w-1 rounded-full bg-[#D8CFC3]" />
                <span>{childCount} فئات</span>
              </>
            )}
          </div>
        </div>

        <ChevronLeft className="h-4 w-4 shrink-0 text-[#C9A962] opacity-40 transition-all duration-300 group-hover:-translate-x-0.5 group-hover:opacity-100" />
      </motion.div>
    </Link>
  );
}
