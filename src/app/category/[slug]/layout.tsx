import type { Metadata } from "next";
import { cache } from "react";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import {
  absoluteUrl,
  buildPageMetadata,
  serializeJsonLd,
  truncateText,
} from "@/lib/seo";

/**
 * Metadata ديناميكية لصفحة القسم مع بيانات Breadcrumb المنظمة.
 * الصفحة نفسها بقيت مكوّن عميل كما هي.
 */

type CategorySeo = {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image: string | null;
};

type CategoryLayoutProps = {
  params: Promise<{ slug: string }>;
  children: ReactNode;
};

export const revalidate = 300;

const getCategory = cache(async (slug: string): Promise<CategorySeo | null> => {
  try {
    return await db.category.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        nameAr: true,
        slug: true,
        image: true,
      },
    });
  } catch (error) {
    console.error("[seo] تعذّر جلب بيانات القسم:", error);
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);

  if (!category) {
    return buildPageMetadata({
      title: "القسم غير موجود",
      description:
        "لم نعثر على هذا القسم في متجر زينة. تصفحي جميع الأقسام المتاحة واختاري ما يناسبك.",
      path: `/category/${slug}`,
      noIndex: true,
    });
  }

  return buildPageMetadata({
    title: category.nameAr,
    description: truncateText(
      `تسوقي منتجات قسم ${category.nameAr} من متجر زينة — تشكيلة مختارة بعناية مع توصيل داخل اليمن.`,
      160,
    ),
    path: `/category/${category.slug}`,
    image: category.image,
    imageAlt: category.nameAr,
    keywords: [
      category.nameAr,
      "قسم",
      "متجر زينة",
      "تسوق أونلاين اليمن",
    ],
  });
}

export default async function CategorySlugLayout({
  params,
  children,
}: CategoryLayoutProps) {
  const { slug } = await params;
  const category = await getCategory(slug);

  const breadcrumbJsonLd = category
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "الرئيسية",
            item: absoluteUrl("/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "الأقسام",
            item: absoluteUrl("/categories"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: category.nameAr,
            item: absoluteUrl(`/category/${category.slug}`),
          },
        ],
      }
    : null;

  return (
    <>
      {breadcrumbJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(breadcrumbJsonLd),
          }}
        />
      )}
      {children}
    </>
  );
}
