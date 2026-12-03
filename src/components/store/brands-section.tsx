"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ChevronLeft, Sparkles } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";

export interface StoreBrand {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  logo?: string | null;
  productCount?: number;
}

const containerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: "easeOut" },
  },
};

/**
 * بعض السجلات القديمة تحتوي أسماء تالفة (حروف بديلة U+FFFD). نعرض الاسم
 * الإنجليزي البديل بدلاً من ظهور «�����» في الواجهة، مع بقاء الاسم الأصلي
 * قابلاً للتصحيح من إدارة الماركات.
 */
function cleanBrandName(value?: string | null): string {
  const text = (value || "").trim();
  return text.includes("\uFFFD") ? "" : text;
}

function brandLabel(brand: StoreBrand): string {
  return cleanBrandName(brand.nameAr) || cleanBrandName(brand.name) || "ماركة";
}

/**
 * قسم «تسوق حسب الماركة» — يقرأ الماركات من نفس إدارة الماركات في لوحة
 * التحكم، ولا يعرض إلا الماركات المرتبطة بمنتجات حتى لا يقع الزائر على
 * نتيجة فارغة. التحديث يصل لحظياً عبر حدث store:updated في الصفحة الرئيسية.
 */
export function BrandsSection({ brands }: { brands: StoreBrand[] }) {
  const reduceMotion = useReducedMotion();

  const visibleBrands = brands
    .filter((brand) => (brand.productCount ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.productCount ?? 0) - (a.productCount ?? 0) ||
        brandLabel(a).localeCompare(brandLabel(b), "ar"),
    );

  if (visibleBrands.length === 0) return null;

  return (
    <section
      aria-labelledby="home-brands-title"
      className="relative overflow-hidden border-y border-[#EDE5DA] bg-[#FAF7F2] py-14 md:py-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(201,169,98,0.16),transparent_72%)]"
      />

      <div className="container relative mx-auto px-4">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mb-8 text-center md:mb-12"
        >
          <span className="mb-3 block text-sm uppercase tracking-[0.3em] text-[#C9A962]">
            الماركات
          </span>
          <h2
            id="home-brands-title"
            className="text-3xl font-bold text-[#3D3021] md:text-5xl"
          >
            تسوق حسب الماركة
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-[#8B7355] md:text-lg">
            ماركات مختارة بعناية — اكتشف منتجاتها المميزة في مكان واحد
          </p>
        </motion.div>

        <motion.div
          variants={reduceMotion ? undefined : containerVariants}
          initial={reduceMotion ? false : "hidden"}
          whileInView={reduceMotion ? undefined : "show"}
          viewport={{ once: true, amount: 0.15 }}
          className="flex flex-wrap justify-center gap-3 md:gap-4"
        >
          {visibleBrands.map((brand) => {
            const label = brandLabel(brand);
            const count = brand.productCount ?? 0;

            return (
              <motion.div
                key={brand.id}
                variants={reduceMotion ? undefined : itemVariants}
                className="w-[calc(50%-0.375rem)] sm:w-44 md:w-48"
              >
                <Link
                  href={`/products?brand=${brand.id}`}
                  className="group flex h-full flex-col items-center rounded-2xl border border-[#E8E0D8] bg-[#FFF7F0] px-4 pb-4 pt-5 text-center shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#C9A962]/70 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962] focus-visible:ring-offset-2"
                >
                  <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[#FAF7F2] ring-1 ring-[#C9A962]/25 transition-transform duration-500 group-hover:scale-105 md:h-[4.5rem] md:w-[4.5rem]">
                    {brand.logo ? (
                      <OptimizedImage
                        src={brand.logo}
                        alt={label}
                        width={72}
                        height={72}
                        sizes="72px"
                        className="h-full w-full object-contain p-1.5"
                      />
                    ) : (
                      <span className="text-2xl font-black text-[#C9A962]">
                        {label.trim().charAt(0) || "ز"}
                      </span>
                    )}
                  </span>

                  <span className="mt-3 block max-w-full truncate text-sm font-bold text-[#3D3021] transition-colors group-hover:text-[#8B7355] md:text-base">
                    {label}
                  </span>

                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#A69B8D]">
                    <Sparkles className="h-3 w-3 text-[#C9A962]" />
                    {count} منتج
                  </span>

                  <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-[#8B7355] transition-colors group-hover:text-[#3D3021]">
                    تصفح الماركة
                    <ChevronLeft className="h-3.5 w-3.5 text-[#C9A962] transition-transform duration-300 group-hover:-translate-x-0.5" />
                  </span>
                </Link>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
