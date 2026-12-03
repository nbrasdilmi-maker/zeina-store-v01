import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";

/**
 * M4 — نسخة خفيفة من الكتالوج مخصّصة لفهرس البحث الضبابي.
 * نفس حقول `buildIndex` فقط: لا صور متعددة، لا ألوان/مقاسات، لا بيانات مستخدم.
 * تُخزَّن في كاش C1 (Redis) ⇒ كل الزوار يشاركون نفس النسخة.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await cachedJson("search-index:v1", 120, async () => {
      const [products, categories] = await Promise.all([
        db.product.findMany({
          where: { isActive: true },
          select: {
            id: true,
            nameAr: true,
            name: true,
            price: true,
            originalPrice: true,
            mainImage: true,
            descriptionAr: true,
            description: true,
            sku: true,
            inStock: true,
            isFeatured: true,
            category: {
              select: {
                id: true,
                nameAr: true,
                name: true,
                slug: true,
                parentId: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        db.category.findMany({
          select: {
            id: true,
            nameAr: true,
            name: true,
            slug: true,
            parentId: true,
            image: true,
            _count: { select: { products: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return { products, categories };
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error("[search-index] فشل جلب الفهرس:", error);
    return NextResponse.json(
      { error: "تعذّر جلب فهرس البحث" },
      { status: 500 },
    );
  }
}
