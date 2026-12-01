import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAnyPermission } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

/**
 * مخزون المحاسبة يُقرأ من جدول المنتجات نفسه — لا نسخة موازية.
 * الكميات تتغير فقط عند إنشاء الطلب (خصم) أو استرداد مرتجع (إضافة).
 */
export async function GET(request: NextRequest) {
  const guard = await requireAnyPermission(request, ["viewReports", "manageExpenses"]);
  if (!guard.ok) return guard.response;

  const onlyActive = request.nextUrl.searchParams.get("active") !== "all";
  const query = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);

  const [products, soldRows, refundedReturns] = await Promise.all([
    db.product.findMany({
      where: {
        ...(onlyActive ? { isActive: true } : {}),
        ...(query
          ? {
              OR: [
                { nameAr: { contains: query, mode: "insensitive" as const } },
                { sku: { contains: query, mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      orderBy: [{ nameAr: "asc" }],
      take: 500,
      select: {
        id: true,
        nameAr: true,
        sku: true,
        price: true,
        costPrice: true,
        stock: true,
        isActive: true,
        mainImage: true,
      },
    }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: { in: ["DELIVERED", "COMPLETED"] } } },
      _sum: { quantity: true },
    }),
    db.orderReturn.findMany({
      where: { status: "REFUNDED" },
      select: { orderId: true },
    }),
  ]);

  const refundedOrderIds = refundedReturns.map((item) => item.orderId);
  const returnedRows = refundedOrderIds.length
    ? await db.orderItem.groupBy({
        by: ["productId"],
        where: { orderId: { in: refundedOrderIds } },
        _sum: { quantity: true },
      })
    : [];

  const soldByProduct = new Map(soldRows.map((row) => [row.productId, row._sum.quantity || 0]));
  const returnedByProduct = new Map(
    returnedRows.map((row) => [row.productId, row._sum.quantity || 0]),
  );

  const items = products.map((product) => {
    const sold = soldByProduct.get(product.id) || 0;
    const returned = returnedByProduct.get(product.id) || 0;
    return {
      ...product,
      sold,
      returned,
      stockValue:
        product.costPrice == null ? null : product.stock * product.costPrice,
    };
  });

  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
