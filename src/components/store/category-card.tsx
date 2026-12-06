"use client";

import { ChromaCardFace } from "./chroma-card-face";

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string;
  parentId?: string | null;
  productCount?: number;
  _count?: { products: number };
  children?: Array<unknown>;
}

/** بطاقة الفئة — تستقبل الفئة كـprops وتحسب الأرقام محلياً */
export function CategoryCard({ category }: { category: Category }) {
  const productCount =
    category.productCount ?? category._count?.products ?? 0;
  const childCount = category.children?.length || 0;

  return (
    <ChromaCardFace
      href={`/products?category=${category.slug}`}
      title={category.nameAr || category.name}
      image={
        category.image ||
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200"
      }
      meta={`${productCount} منتج${childCount > 0 ? ` · ${childCount} فئات` : ""}`}
    />
  );
}
