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
  category?: { id: string; name: string; nameAr: string; slug?: string; parentId?: string | null };
}

interface WishlistItem {
  productId: string;
  name: string;
  nameAr: string;
  price: number;
  originalPrice?: number;
  image: string;
}

/** بطاقة المنتج — كل البيانات والدوال تُمرَّر كـprops */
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
  return (
    <motion.div
      key={product.id}
      variants={variants}
      whileHover={{ y: -6 }}
      className="group w-[calc(50%-6px)] shrink-0 cursor-pointer snap-start sm:w-[calc(33.333%-8.7px)] md:w-[calc(25%-9px)] lg:w-[calc(16.6667%-10px)]"
      onClick={() => onOpen(product.id)}
    >
      <Card className="overflow-hidden rounded-2xl border-0 bg-white shadow-lg transition-all duration-500 hover:shadow-2xl">
        <div className="relative aspect-square overflow-hidden">
          <OptimizedImage
            src={product.mainImage}
            alt={product.nameAr}
            fill
            sizes="(max-width: 639px) 50vw, (max-width: 767px) 33vw, (max-width: 1023px) 25vw, 17vw"
            className="object-cover transition-transform duration-700 group-hover:scale-110"
          />
          <div className="absolute right-3 top-3 flex flex-col gap-2">
            {product.isFeatured && (
              <Badge className="rounded-full border-0 bg-gradient-to-r from-[#C9A962] to-[#B8956E] px-3 py-1 text-white">
                <Star className="ml-1 h-3 w-3" />
                مميز
              </Badge>
            )}
            {product.originalPrice && product.originalPrice > product.price && (
              <Badge className="rounded-full border-0 bg-gradient-to-r from-rose-500 to-pink-500 px-3 py-1 text-white">
                -{Math.round((1 - product.price / product.originalPrice) * 100)}%
              </Badge>
            )}
          </div>

          <button
            type="button"
            aria-label={`إضافة ${product.nameAr} إلى السلة`}
            onClick={(e) => onAddToCart(product, e)}
            className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#3D3021] shadow-lg transition-all hover:scale-110 hover:bg-[#C9A962] hover:text-white"
          >
            <ShoppingCart className="h-4 w-4" />
          </button>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1 rounded-full bg-gradient-to-r from-[#C9A962] to-[#B8956E] text-white hover-neon-effect"
                onClick={(e) => {
                  e.stopPropagation();
                  onWhatsApp(`استفسار عن منتج: ${product.nameAr}`);
                }}
              >
                <MessageCircle className="ml-1 h-4 w-4" />
                استفسار
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full bg-white/90 hover:bg-white"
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
                    isInWishlist(product.id)
                      ? { title: "تمت الإزالة", description: "تم إزالة المنتج من المفضلة" }
                      : { title: "تمت الإضافة", description: "تم إضافة المنتج للمفضلة" },
                  );
                }}
              >
                <Heart
                  className={`h-4 w-4 ${isInWishlist(product.id) ? "fill-rose-500 text-rose-500" : ""}`}
                />
              </Button>
            </div>
          </div>
        </div>

        <CardContent className="p-3.5 md:p-4">
          <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-[#C9A962] md:text-xs">
            {product.category?.nameAr || categoryTitle}
          </p>
          <h4 className="mb-2 min-h-[40px] line-clamp-2 text-sm font-semibold text-[#3D3021] md:min-h-[48px] md:text-base">
            {product.nameAr}
          </h4>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="whitespace-nowrap text-base font-bold text-[#8B7355] md:text-lg">
                {product.price.toLocaleString()} ر.ي
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-xs line-through text-[#A69B8D] md:text-sm">
                  {product.originalPrice.toLocaleString()}
                </span>
              )}
            </div>
            <button
              type="button"
              aria-label={`إضافة ${product.nameAr} إلى السلة`}
              onClick={(e) => onAddToCart(product, e)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#C9A962] to-[#B8956E] text-white shadow-md transition-all hover:scale-110 hover:shadow-lg"
            >
              <ShoppingCart className="h-4 w-4" />
            </button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
