import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

/**
 * طلبات المساعد بـ DTO لا يتضمن الأسعار ولا إجمالي الطلب.
 * الإيراد يُحسب على الخادم ويُرسل كرقم مجمّع فقط.
 */
export async function GET(req: NextRequest) {
  const guard = await requireRole(req, ["AGENT"]);
  if (!guard.ok) return guard.response;

  const agentProducts = await db.product.findMany({
    where: { agentId: guard.user.id },
    select: { id: true, nameAr: true },
  });
  const agentProductIds = agentProducts.map((product) => product.id);

  const orders = await db.order.findMany({
    where: {
      OR: [
        { agentId: guard.user.id },
        ...(agentProductIds.length
          ? [{ items: { some: { productId: { in: agentProductIds } } } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      address: true,
      governorate: true,
      phone: true,
      paymentStatus: true,
      agentId: true,
      customer: { select: { id: true, name: true, phone: true, email: true } },
      items: {
        select: {
          quantity: true,
          product: { select: { nameAr: true, mainImage: true, sku: true } },
        },
      },
    },
  });

  const revenueRows = await db.orderItem.findMany({
    where: {
      // «الدفع عند التسليم» لا يُحتسب قبل التسليم، والمدفوع المرفوض لا يُحتسب.
      order: {
        status: { in: ["DELIVERED", "COMPLETED"] },
        paymentStatus: { not: "REJECTED" },
      },
      productId: { in: agentProductIds },
    },
    select: { price: true, quantity: true },
  });
  const revenue = revenueRows.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  return NextResponse.json({ orders, revenue });
}
