"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ChromaRail } from "./chroma-rail";
import { ChromaCardFace } from "./chroma-card-face";

export interface StoreBrand {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  logo?: string | null;
  productCount?: number;
}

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

        <ChromaRail
          items={visibleBrands}
          label="الماركات"
          renderItem={(brand) => {
            const label = brandLabel(brand);
            return (
              <ChromaCardFace
                href={`/products?brand=${brand.id}`}
                title={label}
                image={brand.logo ?? undefined}
                letter={label.trim().charAt(0) || "ز"}
                meta={`${brand.productCount ?? 0} منتج`}
                actionLabel="تصفح الماركة"
              />
            );
          }}
        />
      </div>
    </section>
  );
}
