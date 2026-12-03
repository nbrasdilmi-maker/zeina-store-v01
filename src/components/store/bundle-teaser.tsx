"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";
import { OptimizedImage } from "@/components/ui/optimized-image";

interface Offer {
  id: string;
  titleAr: string;
  descriptionAr?: string | null;
  image?: string | null;
  price?: number | null;
  originalPrice?: number | null;
  items: Array<{ productId: string }>;
}

/** لمحة خفيفة داخل صفحة المنتج حين يكون المنتج جزءاً من عرض جماعي. */
export function BundleTeaser({ productId }: { productId: string }) {
  const [offer, setOffer] = useState<Offer | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/bundles", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        const found = (data.offers || []).find((item: Offer) =>
          item.items.some((entry) => entry.productId === productId),
        );
        if (active) setOffer(found || null);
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

  if (!offer) return null;

  return (
    <div className="mx-auto mt-4 max-w-6xl px-4">
      <Link
        href={`/offers/${offer.id}`}
        className="group flex items-center gap-3 rounded-2xl border border-[#C9A962]/40 bg-[#FFF7F0]/80 p-3 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99]"
      >
        <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-[#FAF7F2]">
          {offer.image ? (
            <OptimizedImage src={offer.image} alt="" fill sizes="64px" className="object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#8B7355]">
            <Sparkles className="h-3.5 w-3.5" />
            اشتري الباقة كاملة
          </span>
          <span className="block truncate text-sm font-bold text-[#3D3021]">{offer.titleAr}</span>
        </span>
        <span className="shrink-0 text-sm font-black text-[#8B7355]">
          {offer.price ? `${offer.price.toLocaleString("ar-YE")} ر.ي` : "اكتشف العرض"}
        </span>
      </Link>
    </div>
  );
}
