import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAnyPermission } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

function validDay(value: string | null): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** الطلبات المسلَّمة فقط، مرتبطة بالمنتجات والأسعار والمخزون الحالي. */
export async function GET(request: NextRequest) {
  const guard = await requireAnyPermission(request, [
    "viewReports",
    "manageInvoices",
  ]);
  if (!guard.ok) return guard.response;

  const params = request.nextUrl.searchParams;
  const query = (params.get("q") || "").trim().slice(0, 120);
  const digitsQuery = query.replace(/\D/g, "");
  const from = validDay(params.get("from"));
  const toRaw = validDay(params.get("to"));
  const to = toRaw ? new Date(toRaw.getTime() + 86_400_000 - 1) : undefined;
  const take = Math.min(200, Math.max(1, Number(params.get("take")) || 100));

  const orders = await db.order.findMany({
    where: {
      status: { in: ["DELIVERED", "COMPLETED"] },
      ...(from || to
        ? {
            deliveredAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(query
        ? {
            OR: [
              { id: { contains: query, mode: "insensitive" as const } },
              { customer: { name: { contains: query, mode: "insensitive" as const } } },
              { customer: { phone: { contains: query, mode: "insensitive" as const } } },
              { invoice: { number: { contains: query, mode: "insensitive" as const } } },
              ...(digitsQuery
                ? [{ customer: { phone: { contains: digitsQuery, mode: "insensitive" as const } } }]
                : []),
              ...(digitsQuery.length > 9
                ? [
                    {
                      customer: {
                        phone: { contains: digitsQuery.slice(-9), mode: "insensitive" as const },
                      },
                    },
                  ]
                : []),
            ],
          }
        : {}),
    },
    orderBy: [{ deliveredAt: "desc" }, { createdAt: "desc" }],
    take,
    select: {
      id: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      deliveredAt: true,
      paymentMethod: true,
      paymentStatus: true,
      paymentConfirmedAt: true,
      customer: { select: { id: true, name: true, phone: true, email: true } },
      items: {
        select: {
          id: true,
          quantity: true,
          price: true,
          product: {
            select: {
              id: true,
              nameAr: true,
              sku: true,
              stock: true,
              costPrice: true,
              mainImage: true,
            },
          },
        },
      },
      invoice: { select: { number: true, issuedAt: true } },
    },
  });

  const dto = orders.map((order) => ({
    id: order.id,
    status: order.status,
    totalAmount: order.totalAmount,
    createdAt: order.createdAt,
    deliveredAt: order.deliveredAt,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paymentConfirmedAt: order.paymentConfirmedAt,
    customer: order.customer,
    invoiceNumber: order.invoice?.number ?? null,
    items: order.items.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      price: item.price,
      lineTotal: item.price * item.quantity,
      estimatedProfit:
        item.product.costPrice == null
          ? null
          : (item.price - item.product.costPrice) * item.quantity,
      product: {
        id: item.product.id,
        nameAr: item.product.nameAr,
        sku: item.product.sku,
        stock: item.product.stock,
        costPrice: item.product.costPrice,
        mainImage: item.product.mainImage,
      },
    })),
  }));

  return NextResponse.json(
    { orders: dto },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
