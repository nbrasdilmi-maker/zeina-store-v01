"use client";

import { useEffect, useState } from "react";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";
import { AdBanner, type AdBannerData } from "@/components/store/ad-banner";

interface StoreAd {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string | null;
  text?: string | null;
  price?: number | null;
  link?: string | null;
  videoUrl?: string | null;
  productId?: string | null;
  slot: number;
}

/**
 * خانة إعلان في المتجر. تجلب بياناتها من نفس مصدر لوحة الإعلانات،
 * وتعرضها كبانر عريض بهوية زينة — لحظياً وبدون أي مكوّن فوق الهيرو.
 */
export function AdSlot({
  slot,
  inline = false,
}: {
  slot: number;
  /** داخل شبكة منتجات: بدون هوامش إضافية. */
  inline?: boolean;
}) {
  const [ads, setAds] = useState<StoreAd[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/advertisements", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (active) {
          setAds((data.advertisements || []).filter((ad: StoreAd) => ad.slot === slot));
        }
      } catch {
        /* الإعلان مكمّل — لا يكسر الصفحة عند غيابه */
      }
    };
    void load();
    const handler = () => void load();
    window.addEventListener(STORE_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(STORE_UPDATED_EVENT, handler);
    };
  }, [slot]);

  if (ads.length === 0) return null;

  return (
    <section aria-label={`إعلان المتجر - القسم ${slot}`}>
      {ads.map((ad) => {
        const view: AdBannerData = {
          id: ad.id,
          image: ad.image,
          titleAr: ad.titleAr,
          descriptionAr: ad.descriptionAr,
          text: ad.text,
          price: ad.price ?? null,
          videoUrl: ad.videoUrl,
          href: ad.link || (ad.productId ? `/products/${ad.productId}` : "/products"),
        };
        return <AdBanner key={ad.id} ad={view} inline={inline} />;
      })}
    </section>
  );
}
