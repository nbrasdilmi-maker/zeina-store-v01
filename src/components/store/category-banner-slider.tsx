"use client";

import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";

interface CategoryBanner {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string;
  price?: number | null;
  ctaAr?: string;
  link?: string;
}

/** البانر الإعلاني بين أقسام المنتجات — يستقبل البيانات كـprops */
export function CategoryBannerSlider({
  banner,
  onOpen,
}: {
  banner: CategoryBanner;
  onOpen: (link: string) => void;
}) {
  return (
    <div className="relative overflow-hidden rounded-[28px] border border-[#EDE5DA] shadow-xl">
      <motion.div
        initial={{ opacity: 0, scale: 1.02 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="relative aspect-[16/9] cursor-pointer md:aspect-[21/7]"
        onClick={() => onOpen(banner.link || "/products")}
      >
        <OptimizedImage
          src={banner.image}
          alt={banner.titleAr}
          fill
          sizes="(max-width: 767px) 100vw, (max-width: 1279px) 90vw, 1200px"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#3D3021]/90 via-[#3D3021]/30 to-transparent" />
        {banner.price && (
          <div className="absolute right-4 top-4 rounded-full bg-[#C9A962] px-3 py-1 text-sm font-bold text-white shadow-lg">
            {banner.price.toLocaleString("en-US")} ر.ي
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 p-5 text-white md:p-8">
          <h3 className="text-xl font-bold md:text-3xl">{banner.titleAr}</h3>
          {banner.descriptionAr && (
            <p className="mt-1 text-sm text-white/80 line-clamp-1 md:text-base">
              {banner.descriptionAr}
            </p>
          )}
          <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-[#C9A962]">
            {banner.ctaAr}
            <ChevronLeft className="h-4 w-4" />
          </span>
        </div>
      </motion.div>
    </div>
  );
}
