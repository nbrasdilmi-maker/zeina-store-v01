import type { Metadata } from "next";

/**
 * أدوات SEO موحّدة لموقع زينة.
 *
 * الهدف: عنوان ووصف ورابط أساسي (Canonical) وصورة مشاركة موحّدة لكل صفحة،
 * مع الحفاظ على نفس القيم الافتراضية في كل مكان.
 */

export const SITE_NAME = "زينة";
export const SITE_TITLE = "زينة | متجر الأناقة والجمال";
export const SITE_DESCRIPTION =
  "متجر زينة - وجهتك الأولى للأكسسوارات وأدوات التجميل والعطور الفاخرة في اليمن";
export const SITE_LOCALE = "ar_YE";
export const DEFAULT_OG_IMAGE = "/og-image.png";
export const DEFAULT_OG_IMAGE_WIDTH = 1200;
export const DEFAULT_OG_IMAGE_HEIGHT = 630;
export const DEFAULT_OG_IMAGE_ALT = "زينة — متجر الأناقة والجمال";

/**
 * عنوان الموقع النهائي مع احتياطي محلي أثناء التطوير فقط.
 * نضيف https تلقائيًا إذا كتب المالك النطاق بدون بروتوكول.
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const raw = (explicit || "http://localhost:3000").replace(/\/+$/, "");

  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)) return `http://${raw}`;
  return `https://${raw}`;
}

/** يحوّل أي مسار داخلي إلى رابط مطلق صالح لمحركات البحث. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** تنظيف النص وتقصيره لوصف Meta دون كسر الكلمات قدر الإمكان. */
export function truncateText(
  text: string | null | undefined,
  maxLength = 160,
): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;

  const cut = clean.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const safeCut = lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut;

  return `${safeCut.trimEnd()}…`;
}

/** الصور المؤقتة أو Base64 لا تصلح لروابط المشاركة. */
export function isUsableOgImage(src?: string | null): src is string {
  if (!src) return false;
  if (src.startsWith("data:") || src.startsWith("blob:")) return false;
  return src.startsWith("/") || /^https?:\/\//i.test(src);
}

/** تضمين JSON-LD بأمان داخل وسم script. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article";
  noIndex?: boolean;
  keywords?: string[];
}

/**
 * يبني Metadata كاملة لصفحة واحدة:
 * عنوان، وصف، Canonical، Open Graph، وTwitter.
 */
export function buildPageMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  type = "website",
  noIndex = false,
  keywords,
}: PageMetadataOptions): Metadata {
  const canonical = path.startsWith("/") ? path : `/${path}`;
  const ogTitle = title.endsWith(`| ${SITE_NAME}`)
    ? title
    : `${title} | ${SITE_NAME}`;
  const ogImage = isUsableOgImage(image) ? image : DEFAULT_OG_IMAGE;
  const ogImageAlt = imageAlt || DEFAULT_OG_IMAGE_ALT;
  const isDefaultImage = ogImage === DEFAULT_OG_IMAGE;

  const openGraphImage = isDefaultImage
    ? {
        url: ogImage,
        width: DEFAULT_OG_IMAGE_WIDTH,
        height: DEFAULT_OG_IMAGE_HEIGHT,
        alt: ogImageAlt,
      }
    : {
        url: ogImage,
        alt: ogImageAlt,
      };

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical,
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          nocache: true,
        }
      : {
          index: true,
          follow: true,
        },
    openGraph: {
      type,
      locale: SITE_LOCALE,
      url: canonical,
      siteName: SITE_NAME,
      title: ogTitle,
      description,
      images: [openGraphImage],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [ogImage],
    },
  };
}
