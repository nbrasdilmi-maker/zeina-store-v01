"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ChevronLeft, Sparkles } from "lucide-react";
import { ProductCard } from "./product-card";
import { DepthCarousel } from "./depth-carousel";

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

  if (!config?.enabled || products.length === 0) return null;

  return (
    <section
      aria-labelledby="home-new-arrivals-title"
      className="relative overflow-hidden bg-[#FFF7F0] py-16 md:py-24"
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
          className="relative overflow-hidden rounded-[28px] border border-[#C9A962]/25 bg-[#1C1C1C] shadow-[0_30px_80px_-34px_rgba(0,0,0,0.75)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(95%_70%_at_50%_0%,rgba(201,169,98,0.14),transparent_68%)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-[#C9A962]/70 to-transparent"
          />

          <div className="relative z-10 h-[460px] md:h-[520px]">
            <span className="pointer-events-none absolute inset-x-0 top-3 z-[3001] text-center text-xs font-semibold uppercase tracking-[0.22em] text-[#C9A962]">
              منتجات وصل حديثاً
            </span>
            <DepthCarousel
              items={products.map((product) => ({
                image: product.mainImage,
                alt: product.nameAr,
                product,
              }))}
              renderItem={(item) => {
                const product = item.product as NewArrivalsProduct;
                return (
                  <div className="h-full w-full overflow-hidden rounded-[22px] [&>div]:!w-full">
                    <ProductCard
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
                  </div>
                );
              }}
              label="منتجات وصل حديثاً"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
