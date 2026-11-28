"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ChevronLeft, Sparkles } from "lucide-react";
import { ProductCard } from "./product-card";
import { ProductStripControls } from "./product-strip-controls";

export interface NewArrivalsConfig {
  enabled: boolean;
  titleAr: string;
  subtitleAr: string;
  count: number;
  mode: "latest" | "manual";
  productIds: string[];
}

export interface NewArrivalsProduct {
  id: string;
  name: string;
  nameAr: string;
  price: number;
  originalPrice?: number;
  mainImage: string;
  stock: number;
  inStock?: boolean;
  isFeatured: boolean;
  categoryId?: string;
  category?: {
    id: string;
    name: string;
    nameAr: string;
    slug?: string;
    parentId?: string | null;
  };
}

interface WishlistItem {
  productId: string;
  name: string;
  nameAr: string;
  price: number;
  originalPrice?: number;
  image: string;
}

const containerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: "easeOut" },
  },
};

/**
 * قسم «وصل حديثاً» المستقل — يُغذّى من /api/storefront/new-arrivals.
 * يعرض أحدث المنتجات تلقائياً أو اختياراً يدوياً مرتّباً من لوحة التحكم،
 * ويبقى مخفياً تماماً عند إيقافه أو عند عدم وجود منتجات صالحة.
 */
export function NewArrivalsSection({
  config,
  products,
  onOpenProduct,
  onAddToCart,
  onWhatsApp,
  onToggleWishlist,
  isInWishlist,
  showToast,
}: {
  config: NewArrivalsConfig | null;
  products: NewArrivalsProduct[];
  onOpenProduct: (id: string) => void;
  onAddToCart: (product: NewArrivalsProduct, event?: React.MouseEvent) => void;
  onWhatsApp: (message: string) => void;
  onToggleWishlist: (item: WishlistItem) => void;
  isInWishlist: (id: string) => boolean;
  showToast: (options: { title: string; description: string }) => void;
}) {
  const reduceMotion = useReducedMotion();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);

  if (!config?.enabled || products.length === 0) return null;

  const scrollStrip = (direction: 1 | -1) => {
    const element = stripRef.current;
    if (!element) return;
    const max = element.scrollWidth - element.clientWidth;
    if (max <= 0) return;

    const page = element.clientWidth * 0.9;
    const startNorm = Math.abs(element.scrollLeft);
    const targetNorm = Math.min(
      max,
      Math.max(0, startNorm + direction * page),
    );
    const isNegative = element.scrollLeft <= 0;
    element.scrollLeft = isNegative ? -targetNorm : targetNorm;

    const bar = progressRef.current;
    if (bar) {
      bar.style.width = `${Math.max(8, Math.min(100, (targetNorm / max) * 100))}%`;
    }
  };

  const handleScroll = (element: HTMLDivElement) => {
    const bar = progressRef.current;
    if (!bar) return;
    const max = element.scrollWidth - element.clientWidth;
    const ratio = max <= 0 ? 0 : Math.abs(element.scrollLeft) / max;
    bar.style.width = `${Math.max(8, Math.min(100, ratio * 100))}%`;
  };

  return (
    <section
      aria-labelledby="home-new-arrivals-title"
      className="relative overflow-hidden bg-white py-16 md:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(55%_100%_at_50%_0%,rgba(201,169,98,0.14),transparent_72%)]"
      />

      <div className="container relative mx-auto px-4">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between md:mb-10"
        >
          <div>
            <span className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-[#C9A962]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              جديد في زينة
            </span>
            <h2
              id="home-new-arrivals-title"
              className="text-3xl font-bold text-[#3D3021] md:text-5xl"
            >
              {config.titleAr || "وصل حديثاً"}
            </h2>
            {config.subtitleAr ? (
              <p className="mt-3 max-w-xl text-base text-[#8B7355] md:text-lg">
                {config.subtitleAr}
              </p>
            ) : null}
          </div>

          <Link
            href="/products"
            className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[#C9A962] px-5 py-2.5 text-sm font-bold text-[#8B7355] transition-colors hover:bg-[#C9A962] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962] focus-visible:ring-offset-2"
          >
            تصفح كل المنتجات
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </motion.div>

        <motion.div
          variants={reduceMotion ? undefined : containerVariants}
          initial={reduceMotion ? false : "hidden"}
          whileInView={reduceMotion ? undefined : "show"}
          viewport={{ once: true, amount: 0.1 }}
          className="relative overflow-hidden rounded-[28px] border border-[#EDE5DA] bg-gradient-to-b from-[#FFFDF9] to-white shadow-[0_26px_70px_-46px_rgba(61,48,33,0.55)]"
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-[#C9A962]/70 to-transparent"
          />

          <div className="relative">
            <div
              ref={stripRef}
              role="region"
              aria-label="منتجات وصل حديثاً"
              tabIndex={0}
              onScroll={(event) => handleScroll(event.currentTarget)}
              className="no-scrollbar flex gap-3 overflow-x-auto p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A962] sm:gap-4 md:p-6"
            >
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  categoryTitle={product.category?.nameAr || "وصل حديثاً"}
                  variants={reduceMotion ? undefined : itemVariants}
                  onOpen={onOpenProduct}
                  onAddToCart={onAddToCart}
                  onWhatsApp={onWhatsApp}
                  onToggleWishlist={onToggleWishlist}
                  isInWishlist={isInWishlist}
                  showToast={showToast}
                />
              ))}
            </div>

            <ProductStripControls
              count={products.length}
              onPrev={() => scrollStrip(-1)}
              onNext={() => scrollStrip(1)}
              progressRef={(element) => {
                progressRef.current = element;
              }}
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
