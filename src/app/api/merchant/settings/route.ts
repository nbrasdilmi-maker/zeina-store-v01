import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchant } from "@/lib/merchant-auth";
export const dynamic = "force-dynamic";

function settingsView(merchant: any) {
    return {
        id: merchant.id,
        storeName: merchant.storeName,
        storeType: merchant.storeType,
        fullName: merchant.fullName,
        phone: merchant.phone,
        email: merchant.email,
        address: merchant.address,
        jeibWallet: merchant.jeibWallet,
        kashWallet: merchant.kashWallet,
        jawaliWallet: merchant.jawaliWallet,
        transferInfo: merchant.transferInfo,
        commissionAmount: merchant.commissionAmount,
        isApproved: merchant.isApproved,
        isActive: merchant.isActive,
    };
}

// GET - جلب إعدادات التاجر
export async function GET(request: NextRequest) {
    try {
        // SEC-017: استثناء قراءة فقط ليتمكن التاجر الموقوف من معرفة حالته.
        const auth = await requireMerchant(request, { allowInactiveForRead: true });
        if (!auth.ok) return auth.response;

        return NextResponse.json({
            success: true,
            settings: settingsView(auth.merchant),
        });
    } catch (error) {
        console.error("Merchant settings error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}

// PUT - تحديث إعدادات التاجر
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
            select: {
                id: true,
                storeName: true,
                storeType: true,
                fullName: true,
                phone: true,
                email: true,
                address: true,
                jeibWallet: true,
                kashWallet: true,
                jawaliWallet: true,
                transferInfo: true,
                commissionAmount: true,
                isApproved: true,
                isActive: true,
            },
        });

        return NextResponse.json({
            success: true,
            settings: updatedMerchant,
            message: "تم حفظ الإعدادات بنجاح",
        });
    } catch (error) {
        console.error("Update settings error:", error);
        return NextResponse.json(
            { success: false, error: "حدث خطأ في الخادم" },
            { status: 500 }
        );
    }
}
