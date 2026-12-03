"use client";

import { motion, AnimatePresence } from "framer-motion";
import { LayoutGrid, ChevronDown, ChevronLeft } from "lucide-react";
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
  children?: Category[];
}

function countCategories(categories: Category[]): number {
  return categories.reduce(
    (total, category) => total + 1 + countCategories(category.children || []),
    0,
  );
}

function descendantsWithDepth(
  category: Category,
  depth = 1,
): Array<Category & { depth: number }> {
  return (category.children || []).flatMap((child) => [
    { ...child, depth },
    ...descendantsWithDepth(child, depth + 1),
  ]);
}

/** عنوان الأقسام + زر «الأقسام» + القائمة المنسدلة — الحالة تُمرَّر كـprops */
export function CategoriesHeader({
  categories,
  open,
  setOpen,
}: {
  categories: Category[];
  open: boolean;
  setOpen: (value: boolean | ((prev: boolean) => boolean)) => void;
}) {
  const totalCategories = countCategories(categories);
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="text-center mb-10 md:mb-16"
    >
      <span className="text-[#C9A962] text-sm tracking-[0.3em] uppercase mb-4 block">
        استكشف
      </span>
      <h2 className="text-4xl md:text-5xl font-bold text-[#3D3021] mb-4">
        تصفح الفئات
      </h2>
      <p className="text-[#8B7355] max-w-xl mx-auto text-lg">
        اكتشف مجموعتنا المتنوعة من المنتجات الفاخرة المختارة بعناية
      </p>

      <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="group inline-flex items-center gap-2.5 rounded-full border border-[#C9A962]/50 bg-gradient-to-l from-[#FAF7F2] to-white px-5 py-3 shadow-sm transition-all hover:border-[#C9A962] hover:shadow-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#C9A962] to-[#B8956E] text-white">
            <LayoutGrid className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-[#3D3021]">الأقسام</span>
          <span className="rounded-full bg-[#C9A962]/10 px-2 py-0.5 text-[11px] font-bold text-[#8B7355]">
            {totalCategories}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[#C9A962] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new Event("zeina:open-categories"))
          }
          className="inline-flex items-center gap-2 rounded-full border border-[#3D3021]/15 bg-[#FFF7F0] px-5 py-3 text-sm font-bold text-[#3D3021] shadow-sm transition-all hover:border-[#C9A962] hover:shadow-md md:hidden"
        >
          <LayoutGrid className="h-4 w-4 text-[#C9A962]" />
          تسوقي حسب الأقسام
        </button>

        <Link
          href="/categories"
          className="inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-[#8B7355] transition-colors hover:text-[#3D3021]"
        >
          جميع الأقسام
          <ChevronLeft className="h-4 w-4 text-[#C9A962]" />
        </Link>

        <AnimatePresence>
          {open && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                role="menu"
                aria-label="الأقسام"
                className="absolute right-1/2 top-full z-20 mt-3 w-[min(92vw,46rem)] translate-x-1/2 overflow-hidden rounded-3xl border border-[#EDE5DA] bg-[#FFFDF9] text-right shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-[#F1E9DC] bg-gradient-to-l from-[#FAF7F2] to-white px-5 py-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#C9A962]">
                      زينة
                    </p>
                    <p className="text-base font-bold text-[#3D3021]">
                      تسوقي حسب الأقسام
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF7F0] px-3 py-1 text-xs font-bold text-[#8B7355] shadow-sm">
                    {totalCategories} قسماً
                  </span>
                </div>

                <div className="max-h-[55vh] overflow-y-auto p-4">
                  {categories.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {categories.map((category) => {
                        const productCount =
                          category.productCount ?? category._count?.products ?? 0;
                        const descendants = descendantsWithDepth(category);
                        return (
                          <div
                            key={category.id}
                            className="rounded-2xl border border-[#EDE5DA] bg-[#FFF7F0] p-3 shadow-sm transition-all hover:border-[#C9A962]/60 hover:shadow-md"
                          >
                            <Link
                              href={`/products?category=${category.slug}`}
                              onClick={() => setOpen(false)}
                              className="group flex items-center gap-3"
                            >
                              <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl ring-1 ring-[#C9A962]/25">
                                <OptimizedImage
                                  src={
                                    category.image ||
                                    "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200"
                                  }
                                  alt={category.nameAr || category.name}
                                  width={44}
                                  height={44}
                                  sizes="44px"
                                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                                />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold text-[#3D3021]">
                                  {category.nameAr || category.name}
                                </span>
                                <span className="mt-0.5 block text-[11px] text-[#A69B8D]">
                                  {productCount} منتج · {descendants.length} فئات
                                </span>
                              </span>
                              <ChevronLeft className="h-4 w-4 shrink-0 text-[#C9A962] opacity-50 transition-all group-hover:-translate-x-0.5 group-hover:opacity-100" />
                            </Link>

                            {descendants.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1 border-t border-[#F1E9DC] pt-2">
                                {descendants.map((child) => (
                                  <Link
                                    key={child.id}
                                    href={`/products?category=${child.slug}`}
                                    onClick={() => setOpen(false)}
                                    className="rounded-full bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold text-[#8B7355] transition-colors hover:bg-[#C9A962]/15 hover:text-[#3D3021]"
                                  >
                                    {child.depth > 1 ? "↳ " : ""}
                                    {child.nameAr}
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#E8E0D8] bg-[#FFF7F0] px-4 py-10 text-center">
                      <LayoutGrid className="mx-auto mb-3 h-8 w-8 text-[#C9A962]/70" />
                      <p className="text-sm font-bold text-[#3D3021]">
                        لا توجد أقسام بعد
                      </p>
                      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-[#8B7355]">
                        نُحدّث الأقسام باستمرار. يمكنك تصفح جميع المنتجات المتاحة
                        الآن.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1E9DC] bg-[#FFF7F0] px-5 py-4">
                  <span className="text-xs text-[#A69B8D]">
                    {totalCategories} قسماً رئيسياً وفئات فرعية مختارة بعناية
                  </span>
                  <div className="flex items-center gap-3">
                    <Link
                      href="/categories"
                      onClick={() => setOpen(false)}
                      className="text-sm font-bold text-[#8B7355] hover:text-[#3D3021]"
                    >
                      كل الأقسام
                    </Link>
                    <Link
                      href="/products"
                      onClick={() => setOpen(false)}
                      className="rounded-full bg-gradient-to-l from-[#C9A962] to-[#B8956E] px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:from-[#B8956E] hover:to-[#9A7B4F]"
                    >
                      تصفح جميع المنتجات
                    </Link>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
