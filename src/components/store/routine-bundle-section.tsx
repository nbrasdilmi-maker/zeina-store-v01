"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Sparkles } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { useCart } from "@/contexts/cart-context";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";

interface BundleProduct {
  id: string;
  name: string | null;
  nameAr: string;
  mainImage: string;
  price: number;
  originalPrice: number | null;
  stock: number;
  isActive: boolean;
}

interface Offer {
  id: string;
  titleAr: string;
  descriptionAr?: string | null;
  items: Array<{
    productId: string;
    isPrimary?: boolean;
    product: BundleProduct;
  }>;
}

const arNum = (value: number) => value.toLocaleString("ar-YE");

/**
 * قسم «اشتري الروتين كامل» داخل صفحة المنتج.
 * يظهر على أي منتج موجود داخل عرض جماعي نشط، ويعرض البكج كاملاً
 * مع المنتج الأساسي والمنتجات المكملة وزر إضافة المجموعة للسلة.
 */
export function RoutineBundleSection({ productId }: { productId: string }) {
  const { addItems } = useCart();
  const [offer, setOffer] = useState<Offer | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(
          `/api/bundles?productId=${encodeURIComponent(productId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const data = await response.json();
        const found = Array.isArray(data?.offers) ? data.offers[0] : null;
        if (active) setOffer(found ?? null);
      } catch {
        /* العرض مكمّل — لا يكسر صفحة المنتج */
      }
    };
    void load();
    const handler = () => void load();
    window.addEventListener(STORE_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(STORE_UPDATED_EVENT, handler);
    };
  }, [productId]);

  const calc = useMemo(() => {
    if (!offer || offer.items.length === 0) return null;
    const main = offer.items.find((item) => item.isPrimary) ?? offer.items[0];
    return { main, count: offer.items.length };
  }, [offer]);

  if (!offer || !calc) return null;

  const canAdd = offer.items.every(
    (item) => item.product.stock > 0 && item.product.isActive,
  );

  const handleAddAll = () => {
    addItems(
      offer.items
        .filter((item) => item.product.stock > 0 && item.product.isActive)
        .map((item) => ({
          productId: item.productId,
          name: item.product.name || item.product.nameAr,
          nameAr: item.product.nameAr,
          price: item.product.price,
          originalPrice: item.product.originalPrice ?? undefined,
          image: item.product.mainImage,
          quantity: 1,
          stock: item.product.stock,
        })),
    );
  };

  return (
    <section
      className="mx-auto mt-6 max-w-6xl px-4"
      aria-labelledby="routine-bundle-heading"
    >
      <div className="overflow-hidden rounded-[26px] border border-[#E8E0D8] bg-[#FFF9F3] shadow-[0_18px_40px_-28px_rgba(61,48,33,0.45)]">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDE5DA] px-5 py-5 sm:px-7">
          <div>
            <h2
              id="routine-bundle-heading"
              className="flex items-center gap-2 text-lg font-black text-[#3D3021] [text-wrap:balance] sm:text-xl"
            >
              <Sparkles className="h-5 w-5 text-[#C9A962]" aria-hidden="true" />
              اشتري الروتين كامل
            </h2>
            <p className="mt-1 text-xs leading-6 text-[#8B7355] sm:text-sm">
              {offer.descriptionAr || "لعناية متكاملة وتوفير مضاعف .. في خطوة واحدة"}
            </p>
          </div>
        </header>

        <div className="px-5 py-5 sm:px-7">
          <div className="flex snap-x gap-3 overflow-x-auto pb-2" role="list">
            {offer.items.map((item, index) => (
              <div key={item.productId} className="flex shrink-0 items-center gap-3">
                {index > 0 ? (
                  <Plus className="h-4 w-4 shrink-0 text-[#C9A962]" aria-hidden="true" />
                ) : null}
                <article
                  role="listitem"
                  className="relative w-36 shrink-0 snap-start overflow-hidden rounded-2xl border border-[#EDE5DA] bg-white p-2 sm:w-44"
                >
                  <div className="relative mb-2 aspect-square overflow-hidden rounded-xl bg-[#FAF7F2]">
                    {item.product.mainImage ? (
                      <OptimizedImage
                        src={item.product.mainImage}
                        alt={item.product.nameAr}
                        fill
                        sizes="(max-width: 640px) 36vw, 176px"
                        className="object-cover"
                      />
                    ) : null}
                    <span className="absolute start-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-[#C9A962] text-[#2F2618]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    {item.productId === calc.main?.productId ? (
                      <span className="absolute bottom-2 start-2 rounded-full bg-[#3D3021]/90 px-2 py-0.5 text-[10px] font-bold text-white">
                        المنتج الأساسي
                      </span>
                    ) : null}
                  </div>
                  <h3 className="line-clamp-2 min-h-9 text-center text-xs font-bold text-[#3D3021]">
                    {item.product.nameAr}
                  </h3>
                  <p className="mt-1 text-center text-xs font-black text-[#8B7355] tabular-nums">
                    {arNum(item.product.price)} ر.ي
                  </p>
                </article>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-[#EDE5DA] bg-[#FAF7F2] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm font-bold text-[#6B5B4A]">
              المنتجات المحددة ({calc.count})
            </div>
            <button
              type="button"
              onClick={handleAddAll}
              disabled={!canAdd}
              className="min-h-11 rounded-full bg-gradient-to-l from-[#C9A962] to-[#B8956E] px-6 text-sm font-black text-[#2F2618] shadow-lg transition-transform active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A962] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              إضافة المجموعة كاملة للسلة
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}