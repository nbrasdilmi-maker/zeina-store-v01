import type { Metadata } from "next";
import { cache } from "react";
import { db } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  absoluteUrl,
  buildPageMetadata,
  isUsableOgImage,
  serializeJsonLd,
  truncateText,
} from "@/lib/seo";
import ProductDetailClient from "./product-details-client";

/**
 * صفحة المنتج أصبحت صفحة خادم مسؤولة عن SEO فقط،
 * بينما بقي كل سلوك المتجر والتفاعل داخل product-details-client.tsx.
 */

type ProductPageProps = {
  params: Promise<{ id: string }>;
};

type ProductSeo = {
  id: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  price: number;
  mainImage: string;
  images: string;
  stock: number;
  sku: string | null;
  isActive: boolean;
  inStock: boolean;
  category: {
    nameAr: string;
    slug: string;
  } | null;
};

/** نعيد بناء معلومات SEO كل 5 دقائق لتقليل الضغط مع بقاء البيانات حديثة. */
export const revalidate = 300;

const getProduct = cache(async (id: string): Promise<ProductSeo | null> => {
  try {
    return await db.product.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        nameAr: true,
        description: true,
        descriptionAr: true,
        price: true,
        mainImage: true,
        images: true,
        stock: true,
        sku: true,
        isActive: true,
        inStock: true,
        category: {
          select: {
            nameAr: true,
            slug: true,
          },
        },
      },
    });
  } catch (error) {
    console.error("[seo] تعذّر جلب بيانات المنتج:", error);
    return null;
  }
});

function parseProductImages(raw: string | null): string[] {
  try {
    const parsed = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    );
  } catch {
    return [];
  }
}

function buildProductJsonLd(product: ProductSeo) {
  const productUrl = absoluteUrl(`/products/${product.id}`);
  const gallery = parseProductImages(product.images);
  const images = Array.from(
    new Set([product.mainImage, ...gallery].filter(isUsableOgImage)),
  ).map(absoluteUrl);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.nameAr,
    alternateName: product.name,
    url: productUrl,
    description: truncateText(
      product.descriptionAr || product.description || product.nameAr,
      500,
    ),
    image: images.length ? images : [absoluteUrl(DEFAULT_OG_IMAGE)],
    sku: product.sku || product.id,
    brand: {
      "@type": "Brand",
      name: SITE_NAME,
    },
    category: product.category?.nameAr,
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "YER",
      price: product.price,
      availability:
        product.inStock && product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: SITE_NAME,
      },
    },
  };
}

function buildBreadcrumbJsonLd(product: ProductSeo) {
  const items = [
    { name: "الرئيسية", item: absoluteUrl("/") },
    { name: "المنتجات", item: absoluteUrl("/products") },
  ];

  if (product.category?.slug) {
    items.push({
      name: product.category.nameAr,
      item: absoluteUrl(`/category/${product.category.slug}`),
    });
  }

  items.push({
    name: product.nameAr,
    item: absoluteUrl(`/products/${product.id}`),
  });

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product || !product.isActive) {
    return buildPageMetadata({
      title: "المنتج غير موجود",
      description:
        "لم نعثر على هذا المنتج في متجر زينة. تصفحي تشكيلة المنتجات والأقسام المتاحة.",
      path: `/products/${id}`,
      noIndex: true,
    });
  }

  const description = truncateText(
    product.descriptionAr ||
      product.description ||
      `اكتشفي ${product.nameAr} من متجر زينة — جودة وأناقة مع توصيل داخل اليمن.`,
    160,
  );

  return buildPageMetadata({
    title: product.nameAr,
    description,
    path: `/products/${product.id}`,
    image: product.mainImage,
    imageAlt: product.nameAr,
    keywords: [
      product.nameAr,
      product.category?.nameAr,
      "متجر زينة",
      "تسوق أونلاين اليمن",
    ].filter((keyword): keyword is string => Boolean(keyword)),
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const product = await getProduct(id);
  const isAvailable = Boolean(product?.isActive);

  return (
    <>
      {product && isAvailable && (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd(buildProductJsonLd(product)),
            }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd(buildBreadcrumbJsonLd(product)),
            }}
          />
        </>
      )}
      <ProductDetailClient />
    </>
  );
}
