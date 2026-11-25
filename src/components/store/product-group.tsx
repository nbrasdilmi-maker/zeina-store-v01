"use client";

import { motion, type Variants } from "framer-motion";
import { Sparkles, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { ProductCard } from "./product-card";
import { ProductStripControls } from "./product-strip-controls";
import { CategoryBannerSlider } from "./category-banner-slider";

interface Product {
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
  category?: { id: string; name: string; nameAr: string; slug?: string; parentId?: string | null };
}

interface GroupCategory {
  id: string;
  name: string;
  nameAr: string;
  slug?: string;
  image?: string;
  children?: Array<unknown>;
}

interface ProductGroupData {
  category?: GroupCategory | null;
  items: Product[];
}

interface Banner {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string;
  price?: number | null;
  ctaAr?: string;
  link?: string;
}

interface WishlistItem {
  productId: string;
  name: string;
  nameAr: string;
  price: number;
  originalPrice?: number;
  image: string;
}

/** مجموعة منتجات واحدة: ترويسة + شريط بطاقات + بانر بين الأقسام */
export function ProductGroup({
  group,
  groupIndex,
  totalGroups,
  banner,
  variants,
  stripRef,
  progressRef,
  onStripScroll,
  scrollStrip,
  onOpenProduct,
  onAddToCart,
  onWhatsApp,
  onToggleWishlist,
  isInWishlist,
  showToast,
  onOpenBanner,
}: {
  group: ProductGroupData;
  groupIndex: number;
  totalGroups: number;
  banner?: Banner | null;
  variants?: Variants;
  stripRef: (el: HTMLDivElement | null) => void;
  progressRef: (el: HTMLDivElement | null) => void;
  onStripScroll: (el: HTMLDivElement) => void;
  scrollStrip: (direction: 1 | -1) => void;
  onOpenProduct: (id: string) => void;
  onAddToCart: (product: Product, event?: React.MouseEvent) => void;
  onWhatsApp: (message: string) => void;
  onToggleWishlist: (item: WishlistItem) => void;
  isInWishlist: (id: string) => boolean;
  showToast: (options: { title: string; description: string }) => void;
  onOpenBanner: (link: string) => void;
}) {
  const groupCategory = group.category;
  const title = groupCategory
    ? groupCategory.nameAr || groupCategory.name
    : "تشكيلة مختارة";
  const groupSlug = groupCategory?.slug || "";
  const shownProducts = group.items;
  const categoryHref = groupSlug
    ? `/products?category=${groupSlug}`
    : "/products";

  return (
    <div key={groupCategory?.id || "__other__"} className="space-y-10 md:space-y-14">
      <div className="overflow-hidden rounded-[28px] border border-[#EDE5DA] bg-white/60 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1E9DC] bg-gradient-to-l from-[#FAF7F2] to-white px-4 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#FAF7F2] ring-1 ring-[#C9A962]/25">
              {groupCategory?.image ? (
                <OptimizedImage
                  src={groupCategory.image}
                  alt={title}
                  width={44}
                  height={44}
                  sizes="44px"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Sparkles className="h-5 w-5 text-[#C9A962]" />
              )}
            </span>
            <div>
              <h3 className="text-lg font-bold text-[#3D3021] md:text-xl">{title}</h3>
              <p className="mt-0.5 text-xs text-[#A69B8D]">
                {shownProducts.length} منتج ·{" "}
                {groupCategory?.children?.length || 0} فئة فرعية
              </p>
            </div>
          </div>
          <Link
            href={categoryHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A962] px-4 py-2 text-sm font-bold text-[#8B7355] transition-colors hover:bg-[#C9A962] hover:text-white"
          >
            عرض الكل
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </div>

        <div className="relative">
          <div
            ref={stripRef}
            onScroll={(e) => onStripScroll(e.currentTarget)}
            className="no-scrollbar flex gap-3 overflow-x-auto p-4 sm:gap-4 md:p-6"
          >
            {shownProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryTitle={title}
                variants={variants}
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
            count={shownProducts.length}
            onPrev={() => scrollStrip(-1)}
            onNext={() => scrollStrip(1)}
            progressRef={progressRef}
          />
        </div>
      </div>

      {groupIndex < totalGroups - 1 && banner && (
        <CategoryBannerSlider banner={banner} onOpen={onOpenBanner} />
      )}
    </div>
  );
}
