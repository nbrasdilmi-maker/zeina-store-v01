/**
 * محوّل خفيف لبنرات الواجهة إلى صيغة شريط الإعلانات الموجود.
 * الغرض: عرض البنرات المرفوعة في المتجر دون لمس تصميم الهيرو أو الشريط الحالي.
 */
export interface StorefrontBanner {
  id: string;
  image: string;
  titleAr?: string | null;
  descriptionAr?: string | null;
  link?: string | null;
  ctaAr?: string | null;
  isActive?: boolean;
  price?: number | null;
}

export interface PromoAdView {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string;
  price?: number | null;
  link: string;
  ctaAr: string;
}

/** البنرات غير النشطة والمرفوعة بدون صورة لا تظهر في المتجر. */
export function toPromoAds(banners: StorefrontBanner[]): PromoAdView[] {
  return banners
    .filter((banner) => banner?.image && banner.isActive !== false)
    .map((banner) => ({
      id: banner.id,
      image: banner.image,
      titleAr: banner.titleAr || "عروض زينة",
      descriptionAr: banner.descriptionAr || undefined,
      price: banner.price ?? null,
      link: banner.link || "/products",
      ctaAr: banner.ctaAr || "اكتشف العرض",
    }));
}
