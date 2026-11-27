/**
 * محوّل خفيف لبنرات الواجهة إلى صيغة شريط الإعلانات الموجود.
 * الغرض: عرض البنرات المرفوعة دون لمس تصميم الهيرو أو شريط الإعلانات.
 */
export interface BannerImageLike {
  url: string;
  mark?: number | null;
}

export interface StorefrontBanner {
  id: string;
  image: string;
  titleAr?: string | null;
  descriptionAr?: string | null;
  link?: string | null;
  ctaAr?: string | null;
  isActive?: boolean;
  maxImages?: number;
  images?: BannerImageLike[];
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

function markedImages(banner: StorefrontBanner): string[] {
  const images = (banner.images || [])
    .filter((image) => image.mark !== null && image.mark !== undefined)
    .sort((a, b) => (a.mark ?? 0) - (b.mark ?? 0))
    .map((image) => image.url);
  return images.slice(0, banner.maxImages || images.length || 1);
}

/** صورة واحدة لكل بنر، أو عدة بطاقات من الصور المُعلَّمة بنفس الشريط. */
export function toPromoAds(banners: StorefrontBanner[]): PromoAdView[] {
  const result: PromoAdView[] = [];
  for (const banner of banners) {
    if (!banner.image && !(banner.images || []).length) continue;
    if (banner.isActive === false) continue;

    const urls = markedImages(banner);
    const sources = urls.length ? urls : [banner.image];
    sources.forEach((url, index) => {
      if (!url) return;
      result.push({
        id: `${banner.id}-${index}`,
        image: url,
        titleAr: banner.titleAr || "عروض زينة",
        descriptionAr: banner.descriptionAr || undefined,
        price: banner.price ?? null,
        link: banner.link || "/products",
        ctaAr: banner.ctaAr || "اكتشف العرض",
      });
    });
  }
  return result;
}
