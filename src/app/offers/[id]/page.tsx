"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Check, Plus, Sparkles } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { useCart } from "@/contexts/cart-context";
import { IslandNavbar } from "@/components/layout/island-navbar";
import { MeadowFooter } from "@/components/layout/meadow-footer";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";

interface Offer {
  id: string;
  titleAr: string;
  descriptionAr?: string | null;
  image?: string | null;
  price?: number | null;
  originalPrice?: number | null;
  items: Array<{
    productId: string;
    isPrimary?: boolean;
    product: {
      id: string;
      slug?: string | null; // ZS-23
      name: string | null;
      nameAr: string;
      mainImage: string;
      price: number;
      originalPrice: number | null;
      stock: number;
      isActive: boolean;
    };
  }>;
}

export default function OfferDetailsPage() {
  const params = useParams<{ id: string }>();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [loading, setLoading] = useState(true);
  const { addItems } = useCart();

  const calc = useMemo(() => {
    if (!offer) return null;
    const main = offer.items.find((item) => item.isPrimary) ?? offer.items[0];
    return { main, count: offer.items.length };
  }, [offer]);

  const canAdd = Boolean(
    offer && offer.items.every((item) => item.product.stock > 0 && item.product.isActive),
  );

  const handleAddAll = () => {
    if (!offer) return;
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

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/bundles", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        const found = (data.offers || []).find((item: Offer) => item.id === params.id);
        if (active) setOffer(found || null);
      } catch {
        /* تجاهل */
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const handler = () => void load();
    window.addEventListener(STORE_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(STORE_UPDATED_EVENT, handler);
    };
  }, [params.id]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-[#FAF7F2] to-[#F5EFE6]">
      <IslandNavbar />
      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-10">
          <Link href="/" className="mb-6 inline-flex items-center gap-1 text-sm font-bold text-[#8B7355]">
            <ArrowRight className="h-4 w-4" />
            العودة للمتجر
          </Link>

          {loading ? (
            <p className="text-center text-sm text-[#8B7355]">جارٍ تحميل العرض…</p>
          ) : !offer ? (
            <div className="rounded-2xl border border-[#E8E0D8] bg-[#FFF7F0] p-8 text-center">
              <p className="font-bold text-[#3D3021]">هذا العرض غير متاح حالياً.</p>
            </div>
          ) : (
            <article className="overflow-hidden rounded-[28px] border border-[#E8E0D8] bg-[#FFF7F0] shadow-lg">
              <div className="relative h-64 bg-[#FAF7F2]">
                {offer.image && (
                  <OptimizedImage src={offer.image} alt={offer.titleAr} fill sizes="(max-width: 768px) 100vw, 900px" className="object-cover" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-0 right-0 p-5 text-white">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur">
                    <Sparkles className="h-3.5 w-3.5" />
                    عرض جماعي
                  </span>
                  <h1 className="mt-2 text-2xl font-black">{offer.titleAr}</h1>
                </div>
              </div>
              <div className="space-y-5 p-5 sm:p-7">
                {offer.descriptionAr && (
                  <p className="text-sm leading-7 text-[#6B5B4A]">{offer.descriptionAr}</p>
                )}
                <div className="flex snap-x gap-3 overflow-x-auto pb-2" role="list">
                  {offer.items.map((item, index) => (
                    <div key={item.productId} className="flex shrink-0 items-center gap-3">
                      {index > 0 ? (
                        <Plus className="h-4 w-4 shrink-0 text-[#C9A962]" aria-hidden="true" />
                      ) : null}
                      <Link
                        href={`/products/${item.product.slug || item.product.id}`}
                        role="listitem"
                        className="relative w-36 shrink-0 snap-start overflow-hidden rounded-2xl border border-[#EDE5DA] bg-white p-2 transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.96] motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:active:scale-100"
                      >
                        <span className="relative mb-2 block aspect-square overflow-hidden rounded-xl bg-[#FAF7F2]">
                          <OptimizedImage src={item.product.mainImage} alt={item.product.nameAr} fill sizes="(max-width: 640px) 36vw, 176px" className="object-cover" />
                          <span className="absolute start-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-[#C9A962] text-[#2F2618]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          {item.productId === calc?.main?.productId ? (
                            <span className="absolute bottom-2 start-2 rounded-full bg-[#3D3021]/90 px-2 py-0.5 text-[10px] font-bold text-white">
                              المنتج الأساسي
                            </span>
                          ) : null}
                        </span>
                        <span className="line-clamp-2 min-h-9 text-center text-xs font-bold text-[#3D3021]">
                          {item.product.nameAr}
                        </span>
                        <span className="mt-1 block text-center text-xs font-black text-[#8B7355] tabular-nums">
                          {item.product.price.toLocaleString("ar-YE")} ر.ي
                        </span>
                      </Link>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-4 rounded-2xl border border-[#EDE5DA] bg-[#FAF7F2] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm font-bold text-[#6B5B4A]">
                    المنتجات المحددة ({calc?.count ?? 0})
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
            </article>
          )}
        </div>
      </main>
      <MeadowFooter />
    </div>
  );
}
