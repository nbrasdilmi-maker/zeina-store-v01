import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";

/**
 * M4 — نسخة خفيفة من الكتالوج مخصّصة لفهرس البحث الضبابي.
 * نفس حقول `buildIndex` فقط: لا صور متعددة، لا ألوان/مقاسات، لا بيانات مستخدم.
 * تُخزَّن في كاش C1 (Redis) ⇒ كل الزوار يشاركون نفس النسخة.
 */
export const dynamic = "force-dynamic";

const PRODUCT_SELECT = {
  id: true,
  slug: true,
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
} as const;

export async function GET(request: NextRequest) {
  try {
    // M4: بحث خادمي اختياري ?q= — بدون q يبقى سلوك الفهرس الكامل كما هو
    // (توافق كامل مع use-search-index الحالي). مع q نُرجع نتائج محدودة فقط
    // مستفيدة من فهارس pg_trgm (H1) بدل الكتالوج الكامل لكل متصفح.
    const qParam = request.nextUrl.searchParams.get("q");
    if (qParam !== null) {
      const q = qParam.trim().slice(0, 100);
      if (!q) return NextResponse.json({ products: [], categories: [] });
      const data = await cachedJson(
        `search-index:q:${encodeURIComponent(q.toLowerCase())}`,
        60,
        async () => {
          const contains = { contains: q, mode: "insensitive" as const };
          const [products, categories] = await Promise.all([
            db.product.findMany({
              where: {
                isActive: true,
                OR: [
                  { name: contains },
                  { nameAr: contains },
                  { description: contains },
                  { descriptionAr: contains },
                  { sku: contains },
                  {
                    brand: {
                      is: { OR: [{ name: contains }, { nameAr: contains }] },
                    },
                  },
                  {
                    category: {
                      is: { OR: [{ name: contains }, { nameAr: contains }] },
                    },
                  },
                ],
              },
              select: PRODUCT_SELECT,
              orderBy: { createdAt: "desc" },
              take: 30,
            }),
            db.category.findMany({
              where: { OR: [{ name: contains }, { nameAr: contains }] },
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
              take: 10,
            }),
          ]);
          return { products, categories };
        },
      );
      return NextResponse.json(data);
    }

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
