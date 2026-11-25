import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchant } from "@/lib/merchant-auth";
export const dynamic = "force-dynamic";

// GET - جلب معلومات التاجر
export async function GET(request: NextRequest) {
    try {
        // SEC-017: استثناء قراءة فقط ليتمكن التاجر الموقوف من معرفة حالته.
        const auth = await requireMerchant(request, { allowInactiveForRead: true });
        if (!auth.ok) return auth.response;

        return NextResponse.json({
            success: true,
            merchant: auth.merchant,
        });
    } catch (error) {
        console.error("Merchant info error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}

// PUT - تحديث معلومات التاجر
export async function PUT(request: NextRequest) {
    try {
        const auth = await requireMerchant(request);
        if (!auth.ok) return auth.response;

        const body = await request.json();
        const {
            storeName,
            storeType,
            fullName,
            phone,
            email,
            address,
            jeibWallet,
            kashWallet,
            jawaliWallet,
            transferInfo,
        } = body;

        const updatedMerchant = await db.merchant.update({
            where: { id: auth.merchant.id },
            data: {
                storeName,
                storeType,
                fullName,
                phone,
                email,
                address,
                jeibWallet,
                kashWallet,
                jawaliWallet,
                transferInfo,
            },
        });

        return NextResponse.json({
            success: true,
            merchant: updatedMerchant,
            message: "تم تحديث البيانات بنجاح",
        });
    } catch (error) {
        console.error("Merchant update error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}
