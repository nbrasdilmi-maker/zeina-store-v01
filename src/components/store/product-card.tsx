"use client";

import { motion, type Variants } from "framer-motion";
import { Star, ShoppingCart, MessageCircle, Heart } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OptimizedImage } from "@/components/ui/optimized-image";

interface Product {
  id: string;
  slug?: string | null; // ZS-23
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
  actions,
  cartDisabled = false,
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
  /** إعدادات كل قسم — الافتراضي كل الأزرار ظاهرة (الرئيسية لا تتغير). */
  actions?: { cart?: boolean; wishlist?: boolean; whatsapp?: boolean };
  cartDisabled?: boolean;
}) {
  const showCart = actions?.cart !== false;
  const showWishlist = actions?.wishlist !== false;
  const showWhatsApp = actions?.whatsapp !== false;

  const wishlistActive = isInWishlist(product.id);
  const hasDiscount =
    product.originalPrice && product.originalPrice > product.price;

  const discountPercent = hasDiscount
    ? Math.round((1 - product.price / product.originalPrice!) * 100)
    : 0;

  const wishlistItem: WishlistItem = {
    productId: product.id,
    name: product.name,
    nameAr: product.nameAr,
    price: product.price,
    originalPrice: product.originalPrice,
    image: product.mainImage,
  };

  const toggleWishlist = (event: React.MouseEvent) => {
    event.stopPropagation();
    onToggleWishlist(wishlistItem);
    showToast(
      wishlistActive
        ? { title: "تمت الإزالة", description: "تم إزالة المنتج من المفضلة" }
        : { title: "تمت الإضافة", description: "تم إضافة المنتج للمفضلة" },
    );
  };

  return (
    <motion.div
      key={product.id}
      variants={variants}
      whileHover={{ y: -7 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="group w-[calc(45%-6px)] shrink-0 cursor-pointer snap-start sm:w-[calc(33.333%-8.7px)] md:w-[calc(25%-9px)] lg:w-[calc(16.6667%-10px)]"
      onClick={() => onOpen(product.slug || product.id)}
    >
      <Card
        className="
          relative
          overflow-hidden
          rounded-[22px]
          border
          border-[#D6B36A]/35
          bg-[#171512]
          shadow-[0_8px_26px_-10px_rgba(0,0,0,0.65)]
          transition-all
          duration-500
          group-hover:border-[#C9A962]/70
          group-hover:bg-[#1C1C1C]
          group-hover:shadow-[0_18px_44px_-14px_rgba(0,0,0,0.75)]
        "
      >
        {/* إطار داخلي رفيع بلون الذهب — لا أبيض */}
        <div className="pointer-events-none absolute inset-[1px] z-20 rounded-[21px] border border-[#D6B36A]/20" />

        {/* توهّج شمباني خفيف */}
        <div className="pointer-events-none absolute -right-10 -top-10 z-0 h-24 w-24 rounded-full bg-[#D6B36A]/10 blur-2xl transition-all duration-500 group-hover:bg-[#D6B36A]/20" />

        {/* إطار الصورة — كل بيانات المنتج فوقها */}
        <div className="relative aspect-[300/380] w-full overflow-hidden bg-[#171512]">
          <div className="pointer-events-none absolute inset-2 z-10 rounded-[17px] border border-[#D6B36A]/20" />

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
              group-hover:scale-[1.06]
            "
          />

          {/* الشارات */}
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
                  border-[#D6B36A]/30
                  bg-[#25221E]/95
                  px-2.5
                  py-1
                  text-[10px]
                  font-bold
                  text-[#E7C982]
                  shadow-[0_4px_12px_rgba(0,0,0,0.35)]
                  backdrop-blur-sm
                "
              >
                خصم {discountPercent}%
              </Badge>
            )}
          </div>

          {/* أزرار الاستفسار والمفضلة — فوق الصورة */}
          {(showWhatsApp || showWishlist) && (
            <div className="absolute left-3 top-3 z-30 flex gap-2">
              {showWhatsApp && (
                <button
                  type="button"
                  aria-label={`استفسار عن ${product.nameAr}`}
              onClick={(e) => {
                e.stopPropagation();
                onWhatsApp(`استفسار عن منتج: ${product.nameAr}`);
              }}
              className="
                flex
                h-9
                w-9
                items-center
                justify-center
                rounded-full
                border
                border-[#D6B36A]/40
                bg-[#171512]/85
                text-[#E7C982]
                shadow-[0_4px_14px_rgba(0,0,0,0.35)]
                backdrop-blur-md
                transition-transform
                duration-300
                hover:scale-110
                hover:border-[#F5DFAB]
                hover:bg-[#25221E]
                active:scale-[0.96]
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#D6B36A]
              "
            >
              <MessageCircle className="h-4 w-4" />
                </button>
              )}

              {showWishlist && (
                <button
                  type="button"
                  aria-label={`إضافة ${product.nameAr} إلى المفضلة`}
              onClick={toggleWishlist}
              className="
                flex
                h-9
                w-9
                items-center
                justify-center
                rounded-full
                border
                border-[#D6B36A]/40
                bg-[#171512]/85
                text-[#E7C982]
                shadow-[0_4px_14px_rgba(0,0,0,0.35)]
                backdrop-blur-md
                transition-transform
                duration-300
                hover:scale-110
                hover:border-[#F5DFAB]
                hover:bg-[#25221E]
                active:scale-[0.96]
                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#D6B36A]
              "
            >
              <Heart
                className={`h-4 w-4 transition-colors ${
                  wishlistActive
                    ? "fill-[#D6B36A] text-[#D6B36A]"
                    : "text-[#E7C982]"
                }`}
              />
            </button>
              )}
            </div>
          )}

          {/* بيانات المنتج — مرتبة فوق إطار الصورة */}
          <div className="absolute inset-x-0 bottom-3 z-20 p-3.5 md:bottom-4 md:p-4">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="h-px w-4 bg-[#C9A962]/70" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D6B36A] [text-shadow:_0_1px_10px_rgba(0,0,0,0.95)] md:text-[11px]">
                {product.category?.nameAr || categoryTitle}
              </p>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C9A962]/40" />
            </div>

            <h4
              className="
                line-clamp-2
                min-h-[42px]
                text-sm
                font-bold
                leading-6
                text-[#FFF9EC]
                [text-shadow:_0_1px_12px_rgba(0,0,0,0.95)]
                transition-colors
                duration-300
                group-hover:text-[#E7C982]
                md:min-h-[48px]
                md:text-base
              "
            >
              {product.nameAr}
            </h4>

            <div className="my-2 h-px bg-gradient-to-r from-transparent via-[#C9A962]/40 to-transparent" />

            <div className="flex items-end justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
                <span
                  className="
                    whitespace-nowrap
                    text-base
                    font-bold
                    tabular-nums
                    tracking-tight
                    text-[#E7C982]
                    [text-shadow:_0_1px_12px_rgba(0,0,0,0.95)]
                    md:text-lg
                  "
                >
                  {product.price.toLocaleString("en-US")} ر.ي
                </span>

                {hasDiscount && (
                  <span className="whitespace-nowrap text-[10px] text-white/70 line-through [text-shadow:_0_1px_10px_rgba(0,0,0,0.95)] md:text-xs">
                    {product.originalPrice!.toLocaleString("en-US")}
                  </span>
                )}
              </div>

              {/* زر السلة */}
              {showCart && (
                <button
                  type="button"
                  aria-label={`إضافة ${product.nameAr} إلى السلة`}
                  disabled={cartDisabled}
                  onClick={(e) => onAddToCart(product, e)}
                  className="
                  flex
                  h-10
                  w-10
                  shrink-0
                  items-center
                  justify-center
                  rounded-full
                  border
                  border-[#F5DFAB]/60
                  bg-gradient-to-br
                  from-[#D9BB76]
                  via-[#C9A962]
                  to-[#A98245]
                  text-[#FFF9EC]
                  shadow-[0_5px_16px_rgba(82,60,22,0.35)]
                  transition-transform
                  duration-300
                  hover:scale-110
                  active:scale-[0.96]
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-[#D6B36A]
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <ShoppingCart className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
