import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateBannerSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    titleAr: z.string().trim().min(1).max(200).optional(),
    subtitleAr: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    descriptionAr: z.string().nullable().optional(),
    image: z.string().min(1).optional(),
    link: z.string().nullable().optional(),
    ctaAr: z.string().nullable().optional(),
    order: z.coerce.number().int().optional(),
    maxImages: z.coerce.number().int().min(1).max(20).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

/** تعديل بنر أو إيقافه مؤقتاً دون حذفه. */
export async function PUT(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "ads.banners.update");
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const existing = await db.heroBanner.findUnique({
      where: { id },
      select: { id: true, titleAr: true, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "البنر غير موجود" }, { status: 404 });
    }

    const parsed = updateBannerSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
    }

    const banner = await db.heroBanner.update({
      where: { id },
      data: parsed.data,
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.BANNER_UPDATED,
      targetType: "HeroBanner",
      targetId: id,
      metadata: {
        titleAr: existing.titleAr,
        beforeActive: existing.isActive,
        changes: Object.keys(parsed.data),
      },
    });
    void broadcastStoreUpdate({ type: "banners" });

    return NextResponse.json({ success: true, banner });
  } catch (error) {
    console.error("Update banner error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}
