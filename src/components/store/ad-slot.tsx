"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";
import { PromoAdsStrip } from "@/components/store/promo-ads-strip";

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
 * خانة إعلان في المتجر. تجلب البيانات بشكل لحظي وتعرضها عبر شريط الإعلانات
 * الموجود، مع دعم الفيديو ونص العرض دون تغيير أي تصميم قائم.
 */
export function AdSlot({ slot }: { slot: number }) {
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
        /* تجاهل — الإعلان لا يجب أن يكسر الصفحة */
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

  const imageAds = ads
    .filter((ad) => ad.image && !ad.videoUrl)
    .map((ad) => ({
      id: ad.id,
      image: ad.image,
      titleAr: ad.text || ad.titleAr,
      descriptionAr: ad.descriptionAr || undefined,
      price: ad.price ?? null,
      link: ad.link || (ad.productId ? `/products/${ad.productId}` : "/products"),
      ctaAr: "اكتشف العرض",
    }));

  const videoAds = ads.filter((ad) => ad.videoUrl);

  if (imageAds.length === 0 && videoAds.length === 0) return null;

  return (
    <section aria-label={`إعلان المتجر - القسم ${slot}`}>
      <PromoAdsStrip ads={imageAds} onOpenLink={(link) => { window.location.href = link; }} />
      {videoAds.map((ad) => (
        <div key={ad.id} className="mx-auto max-w-5xl px-4 py-6">
          <a
            href={ad.link || (ad.productId ? `/products/${ad.productId}` : "/products")}
            className="block overflow-hidden rounded-2xl border border-[#E8E0D8] shadow-sm"
          >
            <video
              src={ad.videoUrl || undefined}
              poster={ad.image || undefined}
              controls
              playsInline
              muted
              className="w-full"
            />
            {(ad.text || ad.titleAr) && (
              <p className="bg-white p-3 text-center text-sm font-bold text-[#3D3021]">
                {ad.text || ad.titleAr}
              </p>
            )}
          </a>
        </div>
      ))}
    </section>
  );
}
