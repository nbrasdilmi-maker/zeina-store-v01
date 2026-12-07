"use client";

import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";

interface PromoAd {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string;
  price?: number | null;
  ctaAr?: string;
  link?: string;
}

/** شريط الإعلانات الترويجية — يستقبل البيانات دائماً كـprops */
export function PromoAdsStrip({
  ads,
  onOpenLink,
}: {
  ads: PromoAd[];
  onOpenLink: (link: string) => void;
}) {
  if (ads.length === 0) return null;

  return (
    <section className="py-12 bg-[#FFF7F0] overflow-hidden">
      <div className="container mx-auto px-4">
        <div className="flex overflow-x-auto pb-6 gap-4 md:gap-6 snap-x custom-scrollbar">
          {ads.map((ad, index) => (
            <motion.div
              key={ad.id}
              initial={{ opacity: 0, x: 50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="min-w-[85vw] md:min-w-[400px] flex-shrink-0 snap-center cursor-pointer group"
              onClick={() => ad.link && onOpenLink(ad.link)}
            >
              <div className="relative aspect-[16/9] md:aspect-[21/9] rounded-2xl md:rounded-3xl overflow-hidden shadow-lg group-hover:shadow-2xl transition-all duration-500 border border-gray-100">
                <OptimizedImage
                  src={ad.image}
                  alt={ad.titleAr}
                  fill
                  sizes="(max-width: 767px) 85vw, 400px"
                  className="object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent opacity-90" />
                {ad.price && (
                  <div className="absolute top-4 right-4 bg-[var(--gold)] text-white px-3 py-1 rounded-full font-bold text-sm shadow-lg z-10">
                    {ad.price.toLocaleString("en-US")} ر.ي
                  </div>
                )}
                <div className="absolute bottom-0 left-0 right-0 p-5 md:p-8 text-white transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                  <h3 className="text-xl md:text-3xl font-bold mb-1 md:mb-2">{ad.titleAr}</h3>
                  {ad.descriptionAr && (
                    <p className="text-sm md:text-lg text-white/80 line-clamp-1">{ad.descriptionAr}</p>
                  )}
                  <div className="mt-3 flex items-center gap-2 text-sm font-bold text-[var(--gold)] opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    {ad.ctaAr || "اكتشف العرض"}{" "}
                    <ArrowLeft className="h-4 w-4" />
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
