"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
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
    product: { id: string; nameAr: string; mainImage: string; price: number };
  }>;
}

export default function OfferDetailsPage() {
  const params = useParams<{ id: string }>();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [loading, setLoading] = useState(true);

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
            <div className="rounded-2xl border border-[#E8E0D8] bg-white p-8 text-center">
              <p className="font-bold text-[#3D3021]">هذا العرض غير متاح حالياً.</p>
            </div>
          ) : (
            <article className="overflow-hidden rounded-[28px] border border-[#E8E0D8] bg-white shadow-lg">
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
                <div className="grid gap-3 sm:grid-cols-2">
                  {offer.items.map((item) => (
                    <Link
                      key={item.product.id}
                      href={`/products/${item.product.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-[#EDE5DA] p-3 transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
                        <OptimizedImage src={item.product.mainImage} alt="" fill sizes="56px" className="object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-[#3D3021]">{item.product.nameAr}</span>
                        <span className="text-xs text-[#8B7355]">{item.product.price.toLocaleString("ar-YE")} ر.ي</span>
                      </span>
                    </Link>
                  ))}
                </div>
                {(offer.price || offer.originalPrice) && (
                  <div className="flex items-center gap-3 border-t border-[#EDE5DA] pt-4">
                    {offer.originalPrice && (
                      <span className="text-sm text-[#8B7355] line-through">{offer.originalPrice.toLocaleString("ar-YE")} ر.ي</span>
                    )}
                    <span className="text-xl font-black text-[#8B7355]">
                      {offer.price ? `${offer.price.toLocaleString("ar-YE")} ر.ي` : "سعر العرض"}
                    </span>
                  </div>
                )}
              </div>
            </article>
          )}
        </div>
      </main>
      <MeadowFooter />
    </div>
  );
}
