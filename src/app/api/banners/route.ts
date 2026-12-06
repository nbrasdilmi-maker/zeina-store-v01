import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";
import { requirePermission } from "@/lib/admin-api";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { deleteUnusedMedia } from "@/lib/media-deletion";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

// 1. جلب جميع البنرات (مع عزل الجلسة التجريبية)
export async function GET(request: NextRequest) {
    try {
        const showAll = request.nextUrl.searchParams.get("all") === "true";
        if (showAll) {
            const guard = await requirePermission(request, "manageBanners");
            if (!guard.ok) return guard.response;
        }

        const loadBanners = () => db.heroBanner.findMany({
            where: showAll ? undefined : { isActive: true },
            orderBy: { order: "asc" },
            include: {
                images: {
                    where: showAll ? undefined : { mark: { not: null } },
                    orderBy: [{ mark: "asc" }, { createdAt: "asc" }],
                },
            },
        });

        // نسخة الإدارة (all=true) لا تُخزَّن — فيها بنرات غير مفعّلة.
        const banners = showAll
            ? await loadBanners()
            : await cachedJson("banners:public", 120, loadBanners);
        return NextResponse.json({ banners });
    } catch (error) {
        console.error("Error fetching banners:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء جلب البنرات" }, { status: 500 });
    }
}

// 2. إضافة بنر جديد من لوحة التحكم
export async function POST(req: NextRequest) {
    try {
        const guard = await requirePermission(req, "manageBanners");
        if (!guard.ok) return guard.response;

        const body = await req.json();

        const banner = await db.heroBanner.create({
            data: {
                title: body.title || "",
                titleAr: body.titleAr || "",
                subtitleAr: body.subtitleAr,
                description: body.description,
                descriptionAr: body.descriptionAr,
                image: body.image,
                link: body.link,
                ctaAr: body.ctaAr,
                order: parseInt(body.order) || 0,
                maxImages: parseInt(body.maxImages) || 1,
                isActive: body.isActive ?? true,
            }
        });

        await broadcastStoreUpdate({ type: "banners" });
        return NextResponse.json({ success: true, banner, message: "تم إضافة البنر بنجاح" });
    } catch (error) {
        console.error("Error creating banner:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء إضافة البنر" }, { status: 500 });
    }
}

// 3. حذف بنر نهائياً
export async function DELETE(req: NextRequest) {
    try {
        const guard = await requirePermission(req, "ads.banners.delete");
        if (!guard.ok) return guard.response;

        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json({ error: "معرف البنر مطلوب" }, { status: 400 });
        }

        const existing = await db.heroBanner.findUnique({
            where: { id },
            select: { titleAr: true, image: true },
        });
        const studioImages = await db.bannerImage.findMany({
            where: { bannerId: id },
            select: { url: true },
        });

        if (!existing) {
            return NextResponse.json({ error: "البنر غير موجود" }, { status: 404 });
        }

        await db.heroBanner.delete({
            where: { id }
        });

        const cleanup = await deleteUnusedMedia([
            existing.image,
            ...studioImages.map((image) => image.url),
        ]);
        await logAudit({
            actorId: guard.user.id,
            actorName: guard.user.name,
            action: AUDIT_ACTIONS.BANNER_DELETED,
            targetType: "HeroBanner",
            targetId: id,
            metadata: {
                titleAr: existing.titleAr,
                deletedFiles: cleanup.deleted.length,
                skippedFiles: cleanup.skipped.length,
            },
        });

        await broadcastStoreUpdate({ type: "banners" });
        return NextResponse.json({
            success: true,
            deletedFiles: cleanup.deleted.length,
            message: "تم حذف البنر بنجاح",
        });
    } catch (error) {
        console.error("Error deleting banner:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء حذف البنر" }, { status: 500 });
    }
}
