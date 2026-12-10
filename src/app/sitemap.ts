import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { getSiteUrl } from "@/lib/seo";

/**
 * نعيد بناء الخريطة كل ساعة حتى تظهر المنتجات والأقسام الجديدة تلقائيًا.
 * وإذا تعذّر الاتصال بقاعدة البيانات، نعيد الصفحات الأساسية فقط ولا نفشل البناء.
 */
export const revalidate = 3600;

type SitemapEntry = MetadataRoute.Sitemap[number];

function isIndexableImage(src: string | null | undefined): src is string {
  if (!src) return false;
  return src.startsWith("/") || /^https?:\/\//i.test(src);
}

function toAbsoluteImage(siteUrl: string, src: string): string {
  if (/^https?:\/\//i.test(src)) return src;
  return `${siteUrl}${src.startsWith("/") ? src : `/${src}`}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticRoutes: SitemapEntry[] = [
    {
      url: `${siteUrl}/`,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${siteUrl}/products`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/categories`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/about`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/contact`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${siteUrl}/policies`,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  try {
    const [products, categories] = await Promise.all([
      db.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          slug: true,
          mainImage: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
        take: 5000,
      }),
      db.category.findMany({
        select: { slug: true, image: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
        take: 1000,
      }),
    ]);

    const productRoutes: SitemapEntry[] = products.map((product) => ({
      url: `${siteUrl}/products/${product.slug || product.id}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
      images: isIndexableImage(product.mainImage)
        ? [toAbsoluteImage(siteUrl, product.mainImage)]
        : undefined,
    }));

    const categoryRoutes: SitemapEntry[] = categories.map((category) => ({
      url: `${siteUrl}/category/${category.slug}`,
      lastModified: category.updatedAt,
      changeFrequency: "weekly",
      priority: 0.6,
      images: isIndexableImage(category.image)
        ? [toAbsoluteImage(siteUrl, category.image)]
        : undefined,
    }));

    return [...staticRoutes, ...productRoutes, ...categoryRoutes];
  } catch (error) {
    console.error(
      "[sitemap] تعذّر جلب المنتجات أو الأقسام، سيتم استخدام الصفحات الأساسية فقط.",
      error,
    );
    return staticRoutes;
  }
}
