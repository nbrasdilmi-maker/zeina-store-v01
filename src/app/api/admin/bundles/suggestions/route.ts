import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { descendantIds } from "@/lib/catalog-tree";
import { buildBundleSuggestions } from "@/lib/bundle-suggestions";

export const dynamic = "force-dynamic";

/**
 * اقتراحات أتمتة العروض الجماعية للمنتجات الراكدة (قراءة فقط).
 * نفس صلاحية قائمة العروض `manageBundles` — لا إنشاء ولا تعديل هنا.
 * ?days=90 (7..365) ?size=4 (2..6) ?limit=12 (1..24)
 */
export async function GET(request: NextRequest) {
  try {
    const guard = await requirePermission(request, "manageBundles");
    if (!guard.ok) return guard.response;

    const params = request.nextUrl.searchParams;
    const days = Math.min(365, Math.max(7, Number(params.get("days")) || 90));
    const size = Math.min(6, Math.max(2, Number(params.get("size")) || 4));
    const limit = Math.min(24, Math.max(1, Number(params.get("limit")) || 12));

    const [products, salesRows, activeOffers] = await Promise.all([
      db.product.findMany({
        where: { isActive: true, stock: { gt: 0 } },
        select: {
          id: true,
          nameAr: true,
          price: true,
          mainImage: true,
          stock: true,
          costPrice: true,
          categoryId: true,
          createdAt: true,
          category: { select: { nameAr: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 1000,
      }),
      db.orderItem.groupBy({
        by: ["productId"],
        where: { order: { status: { in: ["DELIVERED", "COMPLETED"] } } },
        _sum: { quantity: true },
        _max: { createdAt: true },
      }),
      db.bundleOffer.findMany({
        where: { isActive: true, archived: false },
        select: { items: { select: { productId: true } } },
      }),
    ]);

    const salesByProductId = new Map(
      salesRows.map((row) => [
        row.productId,
        {
          soldQty: row._sum.quantity ?? 0,
          lastSaleAt: row._max.createdAt,
        },
      ]),
    );
    const activeBundleProductIds = new Set(
      activeOffers.flatMap((offer) => offer.items.map((item) => item.productId)),
    );

    // شجرة كل فئة ممثلة في النتائج (استعلام واحد لكل فئة، بالتوازي).
    const categoryIds = [
      ...new Set(
        products.map((p) => p.categoryId).filter((id): id is string => !!id),
      ),
    ];
    const descendantEntries = await Promise.all(
      categoryIds.map(async (categoryId) => {
        try {
          return [categoryId, await descendantIds(categoryId)] as const;
        } catch {
          return [categoryId, [categoryId]] as const;
        }
      }),
    );
    const descendantIdsByCategoryId = Object.fromEntries(descendantEntries);

    const suggestions = buildBundleSuggestions({
      products: products.map((p) => ({
        id: p.id,
        nameAr: p.nameAr,
        price: p.price,
        stock: p.stock,
        isActive: true,
        costPrice: p.costPrice,
        categoryId: p.categoryId,
        categoryNameAr: p.category?.nameAr ?? null,
        createdAt: p.createdAt,
      })),
      salesByProductId,
      activeBundleProductIds,
      descendantIdsByCategoryId,
      daysStagnant: days,
      routineSize: size,
      limit,
    });

    const byId = new Map(products.map((p) => [p.id, p]));
    const light = (id: string) => {
      const p = byId.get(id);
      if (!p) return null;
      const sales = salesByProductId.get(id);
      return {
        id: p.id,
        nameAr: p.nameAr,
        price: p.price,
        mainImage: p.mainImage,
        stock: p.stock,
        soldQty: sales?.soldQty ?? 0,
        lastSaleAt: sales?.lastSaleAt ?? null,
      };
    };

    return NextResponse.json({
      suggestions: suggestions
        .map((s) => {
          const anchor = light(s.anchorId);
          if (!anchor) return null;
          return {
            key: s.key,
            anchor: {
              ...anchor,
              costPrice: byId.get(s.anchorId)?.costPrice ?? null,
              daysStagnant: s.daysStagnant,
              neverSold: s.neverSold,
              stockValue: s.stockValue,
            },
            companions: s.companionIds
              .map(light)
              .filter((c): c is NonNullable<typeof c> => !!c),
            productIds: s.productIds,
            mainProductId: s.mainProductId,
            totalOriginalPrice: s.totalOriginalPrice,
            suggestedTitleAr: s.suggestedTitleAr,
            suggestedDiscountPercent: s.suggestedDiscountPercent,
            reasons: s.reasons,
          };
        })
        .filter((s): s is NonNullable<typeof s> => !!s),
    });
  } catch (error) {
    console.error("Bundle suggestions error:", error);
    return NextResponse.json(
      { error: "تعذّر توليد اقتراحات العروض" },
      { status: 500 },
    );
  }
}
