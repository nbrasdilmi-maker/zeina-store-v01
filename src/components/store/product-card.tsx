"use client";

import { motion, type Variants } from "framer-motion";
import { Star, ShoppingCart, MessageCircle, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OptimizedImage } from "@/components/ui/optimized-image";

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

/** بطاقة المنتج — جميع البيانات والدوال تُمرَّر كـprops */
export function ProductCard({
  product,
  categoryTitle,
  variants,
  onOpen,
  onAddToCart,
  onWhatsApp,
  onToggleWishlist,
  isInWishlist,
  showToast,
}: {
  product: Product;
  categoryTitle: string;
  variants?: Variants;
  onOpen: (id: string) => void;
  onAddToCart: (product: Product, event?: React.MouseEvent) => void;
  onWhatsApp: (message: string) => void;
  onToggleWishlist: (item: WishlistItem) => void;
  isInWishlist: (id: string) => boolean;
  showToast: (options: { title: string; description: string }) => void;
}) {
  const wishlistActive = isInWishlist(product.id);
  const hasDiscount =
    product.originalPrice && product.originalPrice > product.price;

  const discountPercent = hasDiscount
    ? Math.round((1 - product.price / product.originalPrice!) * 100)
    : 0;

  return (
    <motion.div
      key={product.id}
      variants={variants}
      whileHover={{ y: -7 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="group w-[calc(50%-6px)] shrink-0 cursor-pointer snap-start sm:w-[calc(33.333%-8.7px)] md:w-[calc(25%-9px)] lg:w-[calc(16.6667%-10px)]"
      onClick={() => onOpen(product.id)}
    >
      <Card
        className="
          relative
          overflow-hidden
          rounded-[22px]
          border
          border-[#D6B36A]/35
          bg-[#F8F2E8]
          shadow-[0_5px_18px_-7px_rgba(38,32,25,0.22)]
          transition-all
          duration-500
          group-hover:border-[#C9A962]/70
          group-hover:bg-[#FBF6ED]
          group-hover:shadow-[0_16px_38px_-12px_rgba(93,70,31,0.32)]
        "
      >
        {/* Luxury inner frame */}
        <div className="pointer-events-none absolute inset-[1px] z-20 rounded-[21px] border border-white/60" />

        {/* Subtle champagne glow */}
        <div className="pointer-events-none absolute -right-10 -top-10 z-0 h-24 w-24 rounded-full bg-[#D6B36A]/10 blur-2xl transition-all duration-500 group-hover:bg-[#D6B36A]/20" />

        {/* Product Image */}
        <div className="relative aspect-square overflow-hidden bg-[#EEE5D6]">
          {/* Inner image frame */}
          <div className="absolute inset-2 z-10 rounded-[17px] border border-[#D6B36A]/20 pointer-events-none" />

          <OptimizedImage
            src={product.mainImage}
            alt={product.nameAr}
            fill
            sizes="(max-width: 639px) 50vw, (max-width: 767px) 33vw, (max-width: 1023px) 25vw, 17vw"
            className="
              object-cover
              transition-transform
              duration-700
              ease-out
              group-hover:scale-[1.075]
            "
          />

          {/* Soft luxury image overlay */}
          <div
            className="
              pointer-events-none
              absolute
              inset-0
              bg-gradient-to-t
              from-[#171512]/35
              via-transparent
              to-[#FFF8EA]/10
              opacity-70
              transition-opacity
              duration-500
              group-hover:opacity-90
            "
          />

          {/* Featured / Discount badges */}
          <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
            {product.isFeatured && (
              <Badge
                className="
                  rounded-full
                  border
                  border-[#F5DFAB]/50
                  bg-gradient-to-br
                  from-[#D9BB76]
                  via-[#C9A962]
                  to-[#A98245]
                  px-2.5
                  py-1
                  text-[10px]
                  font-semibold
                  text-[#FFF9EC]
                  shadow-[0_4px_12px_rgba(76,55,21,0.25)]
                  backdrop-blur-sm
                "
              >
                <Star className="ml-1 h-3 w-3 fill-current" />
                مميز
              </Badge>
            )}

            {hasDiscount && (
              <Badge
                className="
                  rounded-full
                  border
                  border-[#3D372E]/15
                  bg-[#25221E]/95
                  px-2.5
                  py-1
                  text-[10px]
                  font-bold
                  text-[#E7C982]
                  shadow-[0_4px_12px_rgba(0,0,0,0.22)]
                  backdrop-blur-sm
                "
              >
                خصم {discountPercent}%
              </Badge>
            )}
          </div>

          {/* Wishlist button */}
          <button
            type="button"
            aria-label={`إضافة ${product.nameAr} إلى المفضلة`}
            onClick={(e) => {
              e.stopPropagation();

              onToggleWishlist({
                productId: product.id,
                name: product.name,
                nameAr: product.nameAr,
                price: product.price,
                originalPrice: product.originalPrice,
                image: product.mainImage,
              });

              showToast(
                wishlistActive
                  ? {
                      title: "تمت الإزالة",
                      description: "تم إزالة المنتج من المفضلة",
                    }
                  : {
                      title: "تمت الإضافة",
                      description: "تم إضافة المنتج للمفضلة",
                    },
              );
            }}
            className="
              absolute
              left-3
              top-3
              z-30
              flex
              h-9
              w-9
              items-center
              justify-center
              rounded-full
              border
              border-[#D6B36A]/35
              bg-[#FFFDF8]/95
              text-[#5A5144]
              shadow-[0_4px_14px_rgba(50,40,28,0.18)]
              backdrop-blur-md
              transition-all
              duration-300
              hover:scale-110
              hover:border-[#C9A962]
              hover:bg-[#25221E]
              hover:text-[#D6B36A]
            "
          >
            <Heart
              className={`h-4 w-4 transition-all ${
                wishlistActive
                  ? "fill-[#B8873C] text-[#B8873C]"
                  : "text-[#5A5144]"
              }`}
            />
          </button>

          {/* Quick add to cart */}
          <button
            type="button"
            aria-label={`إضافة ${product.nameAr} إلى السلة`}
            onClick={(e) => onAddToCart(product, e)}
            className="
              absolute
              bottom-3
              left-3
              z-30
              flex
              h-9
              w-9
              items-center
              justify-center
              rounded-full
              border
              border-[#F5DFAB]/60
              bg-gradient-to-br
              from-[#D6B36A]
              to-[#A98245]
              text-[#FFF9EC]
              shadow-[0_5px_15px_rgba(82,60,22,0.28)]
              transition-all
              duration-300
              hover:scale-110
              hover:from-[#E2C783]
              hover:to-[#B9924F]
            "
          >
            <ShoppingCart className="h-4 w-4" />
          </button>

          {/* Hover action panel */}
          <div
            className="
              absolute
              inset-x-2
              bottom-2
              z-20
              rounded-[15px]
              border
              border-[#D6B36A]/20
              bg-[#181714]/90
              p-2
              opacity-0
              translate-y-2
              backdrop-blur-md
              transition-all
              duration-300
              group-hover:translate-y-0
              group-hover:opacity-100
            "
          >
            <div className="flex gap-2">
              <Button
                size="sm"
                className="
                  flex-1
                  rounded-full
                  border
                  border-[#E2C783]/40
                  bg-gradient-to-r
                  from-[#D6B36A]
                  via-[#C9A962]
                  to-[#A98245]
                  text-[11px]
                  font-semibold
                  text-[#FFF9EC]
                  shadow-[0_4px_12px_rgba(92,67,23,0.3)]
                  transition-all
                  hover:brightness-110
                  hover:shadow-[0_6px_18px_rgba(92,67,23,0.4)]
                  hover-neon-effect
                "
                onClick={(e) => {
                  e.stopPropagation();
                  onWhatsApp(`استفسار عن منتج: ${product.nameAr}`);
                }}
              >
                <MessageCircle className="ml-1 h-3.5 w-3.5" />
                استفسار
              </Button>

              <Button
                size="sm"
                variant="ghost"
                className="
                  h-8
                  w-8
                  rounded-full
                  border
                  border-white/10
                  bg-white/10
                  p-0
                  text-white
                  transition-all
                  hover:bg-[#D6B36A]
                  hover:text-[#211F1B]
                "
                onClick={(e) => {
                  e.stopPropagation();

                  onToggleWishlist({
                    productId: product.id,
                    name: product.name,
                    nameAr: product.nameAr,
                    price: product.price,
                    originalPrice: product.originalPrice,
                    image: product.mainImage,
                  });

                  showToast(
                    wishlistActive
                      ? {
                          title: "تمت الإزالة",
                          description: "تم إزالة المنتج من المفضلة",
                        }
                      : {
                          title: "تمت الإضافة",
                          description: "تم إضافة المنتج للمفضلة",
                        },
                  );
                }}
              >
                <Heart
                  className={`h-4 w-4 ${
                    wishlistActive
                      ? "fill-[#D6B36A] text-[#D6B36A]"
                      : "text-white"
                  }`}
                />
              </Button>
            </div>
          </div>
        </div>

        {/* Product information */}
        <CardContent className="relative z-10 bg-gradient-to-b from-[#FBF7EF] to-[#F5EDDF] p-3.5 md:p-4">
          {/* Category */}
          <div className="mb-2 flex items-center gap-2">
            <span className="h-px w-4 bg-[#C9A962]/60" />

            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#A98245] md:text-[10px]">
              {product.category?.nameAr || categoryTitle}
            </p>

            <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C9A962]/30" />
          </div>

          {/* Product title */}
          <h4
            className="
              mb-3
              min-h-[40px]
              line-clamp-2
              text-sm
              font-semibold
              leading-6
              text-[#2C2924]
              transition-colors
              duration-300
              group-hover:text-[#8F6D32]
              md:min-h-[48px]
              md:text-base
            "
          >
            {product.nameAr}
          </h4>

          {/* Divider */}
          <div className="mb-3 h-px bg-gradient-to-r from-transparent via-[#C9A962]/30 to-transparent" />

          {/* Price row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
              <span
                className="
                  whitespace-nowrap
                  text-base
                  font-bold
                  tracking-tight
                  text-[#8F6D32]
                  md:text-lg
                "
              >
                {product.price.toLocaleString()} ر.ي
              </span>

              {hasDiscount && (
                <span className="whitespace-nowrap text-[10px] text-[#A69B8D] line-through md:text-xs">
                  {product.originalPrice!.toLocaleString()}
                </span>
              )}
            </div>

            {/* Bottom cart button */}
            <button
              type="button"
              aria-label={`إضافة ${product.nameAr} إلى السلة`}
              onClick={(e) => onAddToCart(product, e)}
              className="
                relative
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center
                overflow-hidden
                rounded-full
                border
                border-[#F1D89C]/60
                bg-gradient-to-br
                from-[#D9BB76]
                via-[#C9A962]
                to-[#A98245]
                text-[#FFF9EC]
                shadow-[0_5px_14px_rgba(91,67,25,0.25)]
                transition-all
                duration-300
                hover:scale-110
                hover:shadow-[0_8px_20px_rgba(91,67,25,0.35)]
              "
            >
              <span className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent opacity-0 transition-opacity duration-300 hover:opacity-100" />

              <ShoppingCart className="relative z-10 h-4 w-4" />
            </button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}