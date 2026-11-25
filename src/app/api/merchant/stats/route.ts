import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchant } from "@/lib/merchant-auth";
export const dynamic = "force-dynamic";

// GET - جلب إحصائيات التاجر
export async function GET(request: NextRequest) {
    try {
        const auth = await requireMerchant(request);
        if (!auth.ok) return auth.response;
        const merchant = auth.merchant;

        // AUD-1A-20F: isActive يُستخدم لعدد المنتجات المعروضة فقط.
        // قائمة كل المنتجات لازمة لحساب مبالغ البنود التاريخية حتى لو أُوقف المنتج.
        const [activeProducts, products] = await Promise.all([
            db.product.count({
                where: { merchantId: merchant.id, isActive: true },
            }),
            db.product.findMany({
                where: { merchantId: merchant.id },
                select: { id: true },
            }),
        ]);

        const productIds = products.map((p) => p.id);

        // AUD-1A-20F: select صريح — لا بيانات عميل ولا حقول طلب غير لازمة للحساب.
        const orderItems = await db.orderItem.findMany({
            where: { productId: { in: productIds } },
            select: {
                orderId: true,
                price: true,
                quantity: true,
                order: {
                    select: { status: true },
                },
            },
        });

        const totalProducts = activeProducts;
        const uniqueOrders = new Set(orderItems.map((item) => item.orderId));
        const totalOrders = uniqueOrders.size;

        // قيمة بنود التاجر عبر كل حالات الطلبات — التعريف السابق لـ totalSales.
        const totalOrderValue = orderItems.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0,
        );

        // AUD-1A-20K: السجل المالي هو المصدر الموثوق للإيراد والعمولة المؤكدة.
        // يُحدَّث في PUT /api/orders داخل نفس المعاملة التي تنقل الطلب
        // PENDING → CONFIRMED، بنسبة العمولة وقت التأكيد (لا النسبة الحالية)،
        // ولذلك لا تُعاد حسابته هنا من بنود قديمة بنسبة التاجر الحالية.
        const paidRevenue = merchant.totalSales ?? 0;
        const totalCommission = merchant.totalCommission ?? 0;
        // حقل توافق مع الواجهة الحالية؛ ليس ربحاً صافياً مُدقّقاً.
        const netProfit = paidRevenue - totalCommission;

        const pendingOrders = new Set(
            orderItems
                .filter((item) => item.order.status === "PENDING")
                .map((item) => item.orderId),
        ).size;

        const completedOrders = new Set(
            orderItems
                .filter(
                    (item) =>
                        item.order.status === "DELIVERED" ||
                        item.order.status === "COMPLETED",
                )
                .map((item) => item.orderId),
        ).size;

        return NextResponse.json({
            success: true,
            stats: {
                totalProducts,
                totalOrders,
                // totalSales محفوظ للتوافق مع الواجهة ويساوي totalOrderValue.
                totalSales: totalOrderValue,
                totalOrderValue,
                paidRevenue,
                totalCommission,
                netProfit,
                pendingOrders,
                completedOrders,
            },
        });
    } catch (error) {
        console.error("Merchant stats error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}
