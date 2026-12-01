import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAnyPermission } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

function validDay(value: string | null): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function GET(request: NextRequest) {
  const guard = await requireAnyPermission(request, [
    "viewReports",
    "manageExpenses",
    "manageInvoices",
  ]);
  if (!guard.ok) return guard.response;

  const params = request.nextUrl.searchParams;
  const from = validDay(params.get("from"));
  const toRaw = validDay(params.get("to"));
  const to = toRaw ? new Date(toRaw.getTime() + 86_400_000 - 1) : undefined;

  const dateFilter = (field: "deliveredAt" | "spentAt" | "createdAt") =>
    from || to
      ? {
          [field]: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {};

  const [revenueAggr, ordersCount, refundsAggr, expensesAggr] = await Promise.all([
    db.order.aggregate({
      _sum: { totalAmount: true },
      where: {
        status: { in: ["DELIVERED", "COMPLETED"] },
        paymentStatus: { not: "REJECTED" },
        ...dateFilter("deliveredAt"),
      },
    }),
    db.order.count({
      where: {
        status: { in: ["DELIVERED", "COMPLETED"] },
        paymentStatus: { not: "REJECTED" },
        ...dateFilter("deliveredAt"),
      },
    }),
    db.orderReturn.aggregate({
      _sum: { amount: true },
      where: { status: "REFUNDED", ...dateFilter("createdAt") },
    }),
    db.expense.aggregate({
      _sum: { amount: true },
      where: dateFilter("spentAt"),
    }),
  ]);

  const revenue = revenueAggr._sum.totalAmount || 0;
  const refunds = refundsAggr._sum.amount || 0;
  const expenses = expensesAggr._sum.amount || 0;

  // رسم آخر 7 أيام — مبيعات مسلَّمة مقابل مصروفات.
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);

  const [recentOrders, recentExpenses] = await Promise.all([
    db.order.findMany({
      where: {
        status: { in: ["DELIVERED", "COMPLETED"] },
        paymentStatus: { not: "REJECTED" },
        deliveredAt: { gte: start },
      },
      select: { deliveredAt: true, totalAmount: true },
    }),
    db.expense.findMany({
      where: { spentAt: { gte: start } },
      select: { spentAt: true, amount: true },
    }),
  ]);

  const buckets = new Map<string, { revenue: number; expenses: number }>();
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(start);
    day.setDate(day.getDate() + i);
    buckets.set(day.toISOString().slice(0, 10), { revenue: 0, expenses: 0 });
  }

  for (const order of recentOrders) {
    if (!order.deliveredAt) continue;
    const key = order.deliveredAt.toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) bucket.revenue += order.totalAmount;
  }
  for (const expense of recentExpenses) {
    const key = expense.spentAt.toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) bucket.expenses += expense.amount;
  }

  const series = [...buckets.entries()].map(([date, values]) => ({
    date,
    label: new Intl.DateTimeFormat("ar-YE", { weekday: "short" }).format(new Date(date)),
    ...values,
  }));

  return NextResponse.json(
    {
      summary: {
        revenue,
        refunds,
        expenses,
        net: revenue - refunds - expenses,
        orders: ordersCount,
      },
      series,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
