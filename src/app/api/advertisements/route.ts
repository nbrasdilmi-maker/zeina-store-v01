import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";
import { requirePermission } from "@/lib/admin-api";
import { isAdVisible } from "@/lib/ad-visibility";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { deleteUnusedMedia } from "@/lib/media-deletion";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

const createAdSchema = z.object({
  title: z.string().optional(),
  titleAr: z.string().min(1).max(200),
  description: z.string().nullable().optional(),
  descriptionAr: z.string().nullable().optional(),
  price: z.union([z.coerce.number().min(0), z.null()]).optional(),
  image: z.string().optional(),
  link: z.string().nullable().optional(),
  ctaAr: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  startDate: z.union([z.coerce.date(), z.null()]).optional(),
  endDate: z.union([z.coerce.date(), z.null()]).optional(),
  slot: z.coerce.number().int().min(1).max(5).optional(),
  text: z.string().nullable().optional(),
  videoUrl: z.string().nullable().optional(),
  images: z.string().nullable().optional(),
  productId: z.string().nullable().optional(),
  durationType: z.string().nullable().optional(),
  durationValue: z.coerce.number().int().nullable().optional(),
}).refine((data) => Boolean(data.image || data.videoUrl), {
  message: "صورة أو فيديو مطلوب",
});

// 1. جلب جميع الإعلانات الترويجية (مع عزل الجلسة التجريبية)
export async function GET(request: NextRequest) {
    try {
        const showAll = request.nextUrl.searchParams.get("all") === "true";
        if (showAll) {
            const guard = await requirePermission(request, "manageAds");
            if (!guard.ok) return guard.response;
        }

        const loadAds = () => db.advertisement.findMany({
            orderBy: [{ slot: "asc" }, { createdAt: "desc" }]
        });

        // نسخة الإدارة لا تُخزَّن — والزائر يُحدَّث خلال 30 ثانية كحد أقصى.
        const ads = showAll
            ? await loadAds()
            : await cachedJson("ads:public", 30, loadAds);
        const visible = showAll ? ads : ads.filter((ad) => isAdVisible(ad));
        return NextResponse.json({ advertisements: visible });
    } catch (error) {
        console.error("Error fetching advertisements:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء جلب الإعلانات" }, { status: 500 });
    }
}

// 2. إضافة إعلان ترويجي جديد
export async function POST(req: NextRequest) {
    try {
        const guard = await requirePermission(req, "manageAds");
        if (!guard.ok) return guard.response;

        const parsed = createAdSchema.safeParse(await req.json().catch(() => null));
        if (!parsed.success) {
            return NextResponse.json({ error: "بيانات الإعلان غير صالحة" }, { status: 400 });
        }
        const body = parsed.data;

        const ad = await db.advertisement.create({
            data: {
                title: body.title || body.titleAr,
                titleAr: body.titleAr,
                description: body.description ?? null,
                descriptionAr: body.descriptionAr ?? null,
                price: body.price ?? null,
                image: body.image || "",
                link: body.link ?? null,
                ctaAr: body.ctaAr ?? null,
                isActive: body.isActive ?? true,
                startDate: body.startDate ?? null,
                endDate: body.endDate ?? null,
                slot: body.slot ?? 1,
                text: body.text ?? null,
                videoUrl: body.videoUrl ?? null,
                images: body.images ?? null,
                productId: body.productId ?? null,
                durationType: body.durationType ?? null,
                durationValue: body.durationValue ?? null,
            }
        });

        await broadcastStoreUpdate({ type: "ads" });
        return NextResponse.json({ success: true, advertisement: ad, message: "تم إضافة الإعلان بنجاح" });
    } catch (error) {
        console.error("Error creating advertisement:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء إضافة الإعلان" }, { status: 500 });
    }
}

// 3. حذف إعلان نهائياً
export async function DELETE(req: NextRequest) {
    try {
        const guard = await requirePermission(req, "ads.promos.delete");
        if (!guard.ok) return guard.response;

        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json({ error: "معرف الإعلان مطلوب" }, { status: 400 });
        }

        const existing = await db.advertisement.findUnique({
            where: { id },
            select: { titleAr: true, image: true, images: true },
        });

        if (!existing) {
            return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });
        }

        await db.advertisement.delete({
            where: { id }
        });

        const cleanup = await deleteUnusedMedia([
            existing.image,
            existing.images,
        ]);
        await logAudit({
            actorId: guard.user.id,
            actorName: guard.user.name,
            action: AUDIT_ACTIONS.ADVERTISEMENT_DELETED,
            targetType: "Advertisement",
            targetId: id,
            metadata: {
                titleAr: existing.titleAr,
                deletedFiles: cleanup.deleted.length,
                skippedFiles: cleanup.skipped.length,
            },
        });

        await broadcastStoreUpdate({ type: "ads" });
        return NextResponse.json({
            success: true,
            deletedFiles: cleanup.deleted.length,
            message: "تم حذف الإعلان بنجاح",
        });
    } catch (error) {
        console.error("Error deleting advertisement:", error);
        return NextResponse.json({ error: "حدث خطأ أثناء حذف الإعلان" }, { status: 500 });
    }
}
