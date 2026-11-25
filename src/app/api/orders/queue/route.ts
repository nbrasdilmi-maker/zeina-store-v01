import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";

// AUD-1A-02: الطلبات المتاحة للاستلام من المندوبات.
// الحقول مقيّدة بما يلزم للاستلام فقط: لا بيانات عميلة، لا هاتف، لا مبالغ،
// ولا paymentDetails. الاستلام نفسه يتم عبر PUT /api/orders بشكل ذرّي.
export const dynamic = "force-dynamic";

const QUEUE_LIMIT = 50;

export async function GET(request: NextRequest) {
  try {
    // verifyAuth يقرأ الدور وحالة الحساب (isActive/isVerified) من قاعدة البيانات.
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    if (authUser.role !== "AGENT") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const orders = await db.order.findMany({
      where: {
        agentId: null,
        status: "PENDING",
      },
      orderBy: { createdAt: "asc" },
      take: QUEUE_LIMIT,
      select: {
        id: true,
        status: true,
        createdAt: true,
        governorate: true,
        items: {
          select: {
            quantity: true,
            product: {
              select: {
                nameAr: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Get order queue error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب طلبات المتجر" },
      { status: 500 },
    );
  }
}
