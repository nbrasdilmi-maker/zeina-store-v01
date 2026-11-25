import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

/**
 * ملف robots الموحّد.
 * - في الإنتاج: يجب ضبط NEXT_PUBLIC_SITE_URL على النطاق النهائي.
 * - محليًا: localhost.
 */

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/cart",
          "/checkout",
          "/dashboard",
          "/download",
          "/reset-password",
          "/wishlist",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
