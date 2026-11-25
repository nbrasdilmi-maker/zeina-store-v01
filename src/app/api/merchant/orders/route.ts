import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchant } from "@/lib/merchant-auth";

export const dynamic = "force-dynamic";

// GET - جلب طلبات منتجات التاجر
// AUD-1A-20: بنود متجر التاجر فقط، وبلا بيانات عميل أو إجمالي طلب كامل.
export async function GET(request: NextRequest) {
    try {
        const auth = await requireMerchant(request);
        if (!auth.ok) return auth.response;

        const products = await db.product.findMany({
            where: { merchantId: auth.merchant.id },
            select: { id: true },
        });

        const productIds = products.map((p) => p.id);

        const orderItems = await db.orderItem.findMany({
            where: { productId: { in: productIds } },
            select: {
                id: true,
                orderId: true,
                productId: true,
                quantity: true,
                price: true,
                color: true,
                createdAt: true,
                product: {
                    select: { id: true, name: true, nameAr: true },
                },
                order: {
                    // لا totalAmount ولا customerId: لا تسريب لمبالغ/هوية عملاء.
                    select: {
                        id: true,
                        status: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: { createdAt: "desc" },
        });

        // مجموع بنود هذا التاجر لكل طلب، من الأسعار المخزّنة وقت الطلب.
        const subtotals = new Map<string, number>();
        for (const item of orderItems) {
            const lineTotal = item.price * item.quantity;
            subtotals.set(item.orderId, (subtotals.get(item.orderId) ?? 0) + lineTotal);
        }

        const scopedItems = orderItems.map((item) => ({
            ...item,
            lineTotal: item.price * item.quantity,
            order: {
                ...item.order,
                merchantSubtotal: subtotals.get(item.orderId) ?? 0,
            },
        }));

        return NextResponse.json({ success: true, orderItems: scopedItems });
    } catch (error) {
        console.error("Merchant orders error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}
