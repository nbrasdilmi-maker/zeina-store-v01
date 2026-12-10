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
          p-0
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

          {/* أزرار الاستفسار والسلة والمفضلة — فوق الصورة */}
          {(showWhatsApp || showWishlist || showCart) && (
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

              {showCart && (
                <button
                  type="button"
                  aria-label={`إضافة ${product.nameAr} إلى السلة`}
                  disabled={cartDisabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToCart(product, e);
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
                 disabled:cursor-not-allowed
                 disabled:opacity-50
               "
                >
                  <ShoppingCart className="h-4 w-4" />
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

          {/* تدرج شفاف خفيف خلف النصوص — يبرزها دون حجب صورة المنتج */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24 rounded-b-[22px] bg-gradient-to-t from-[#071F28]/92 via-[#0A3340]/60 to-transparent" />

          {/* بيانات المنتج — ارتفاع مدمج فاخر */}
          <div className="absolute inset-x-0 bottom-0 z-20 px-2.5 pb-2 md:px-3 md:pb-2.5">
            <div className="mb-0 flex items-center gap-2">
              <span className="h-px w-4 bg-[#C9A962]/70" />
              <p className="text-[9px] font-semibold uppercase leading-none tracking-[0.12em] text-[#D6B36A] [text-shadow:_0_1px_8px_rgba(0,0,0,0.9)] md:text-[10px]">
                {product.category?.nameAr || categoryTitle}
              </p>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#C9A962]/40" />
            </div>

            <h4
              className="line-clamp-1 text-xs font-bold leading-4 text-[#FFF9EC] [text-shadow:_0_1px_10px_rgba(0,0,0,0.95)] transition-colors duration-300 group-hover:text-[#E7C982] md:text-[13px]"
            >
              {product.nameAr}
            </h4>

            <div className="flex items-end justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-baseline gap-1.5">
                <span
                  className="whitespace-nowrap text-sm font-bold tabular-nums tracking-tight text-[#E7C982] [text-shadow:_0_1px_10px_rgba(0,0,0,0.95)] md:text-base"
                >
                  {product.price.toLocaleString("en-US")} ر.ي
                </span>

                {hasDiscount && (
                  <span className="whitespace-nowrap text-[9px] text-white/70 line-through [text-shadow:_0_1px_8px_rgba(0,0,0,0.9)] md:text-[10px]">
                    {product.originalPrice!.toLocaleString("en-US")}
                  </span>
                )}
              </div>

            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
