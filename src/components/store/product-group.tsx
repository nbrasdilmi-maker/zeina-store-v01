"use client";

import { motion, type Variants } from "framer-motion";
import { Sparkles, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { ProductCard } from "./product-card";
import { DepthCarousel } from "./depth-carousel";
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
      <div className="overflow-hidden rounded-[28px] border border-[#C9A962]/25 bg-[#1C1C1C] shadow-[0_30px_80px_-34px_rgba(0,0,0,0.75)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C9A962]/15 bg-[#C9A962]/[0.045] px-4 py-4 md:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/5 ring-1 ring-[#C9A962]/30">
              {groupCategory?.image ? (
                <OptimizedImage
                  src={groupCategory.image}
                  alt={title}
                  width={44}
                  height={44}
                  sizes="44px"
                  className="h-full w-full object-cover opacity-80"
                />
              ) : (
                <Sparkles className="h-5 w-5 text-[#C9A962]" />
              )}
            </span>
            <div>
              <h3 className="text-lg font-bold text-[#F3E7CE] md:text-xl">{title}</h3>
              <p className="mt-0.5 text-xs text-white/55">
                {shownProducts.length} منتج ·{" "}
                {groupCategory?.children?.length || 0} فئة فرعية
              </p>
            </div>
          </div>
          <Link
            href={categoryHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A962]/60 px-4 py-2 text-sm font-bold text-[#E8D5A3] transition-colors hover:bg-[#C9A962] hover:text-[#1C1C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962]"
          >
            عرض الكل
            <ChevronLeft className="h-4 w-4" />
          </Link>
        </div>

        <div className="relative z-10 h-[440px] md:h-[500px]">
          <DepthCarousel
            items={shownProducts.map((product) => ({
              image: product.mainImage,
              alt: product.nameAr,
              product,
            }))}
            renderItem={(item) => {
              const product = item.product as Product;
              return (
                <div className="h-full w-full overflow-hidden rounded-[22px] [&>div]:!w-full">
                  <ProductCard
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
                </div>
              );
            }}
            label={`منتجات ${title}`}
          />
        </div>
      </div>

      {groupIndex < totalGroups - 1 && banner && (
        <CategoryBannerSlider banner={banner} onOpen={onOpenBanner} />
      )}
    </div>
  );
}
