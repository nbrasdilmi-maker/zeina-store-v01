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

const updateAdSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    titleAr: z.string().trim().min(1).max(200).optional(),
    description: z.string().nullable().optional(),
    descriptionAr: z.string().nullable().optional(),
    price: z.union([z.coerce.number().min(0), z.null()]).optional(),
    image: z.string().min(1).optional(),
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
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

/** تعديل إعلان أو تعطيله/تفعيله مؤقتاً دون حذفه. */
export async function PUT(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "manageAds");
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const existing = await db.advertisement.findUnique({
      where: { id },
      select: { id: true, titleAr: true, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "الإعلان غير موجود" }, { status: 404 });
    }

    const parsed = updateAdSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات التحديث غير صالحة" },
        { status: 400 },
      );
    }

    const advertisement = await db.advertisement.update({
      where: { id },
      data: parsed.data,
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.ADVERTISEMENT_UPDATED,
      targetType: "Advertisement",
      targetId: id,
      metadata: {
        titleAr: existing.titleAr,
        beforeActive: existing.isActive,
        changes: Object.keys(parsed.data),
      },
    });
    void broadcastStoreUpdate({ type: "ads" });

    return NextResponse.json({ success: true, advertisement });
  } catch (error) {
    console.error("Update advertisement error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}
