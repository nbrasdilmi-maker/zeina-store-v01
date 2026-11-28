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

const updateSchema = z
  .strictObject({
    titleAr: z.string().trim().min(1).max(200).optional(),
    title: z.string().nullable().optional(),
    descriptionAr: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    videoUrl: z.string().nullable().optional(),
    price: z.union([z.coerce.number().min(0), z.null()]).optional(),
    originalPrice: z.union([z.coerce.number().min(0), z.null()]).optional(),
    startsAt: z.union([z.coerce.date(), z.null()]).optional(),
    endsAt: z.union([z.coerce.date(), z.null()]).optional(),
    durationType: z.string().nullable().optional(),
    durationValue: z.coerce.number().int().nullable().optional(),
    isActive: z.boolean().optional(),
    archived: z.boolean().optional(),
    productIds: z.array(z.string()).min(1).max(30).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

export async function PUT(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "ads.bundles.update");
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const existing = await db.bundleOffer.findUnique({
      where: { id },
      select: { id: true, titleAr: true, archived: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }

    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
    }
    const { productIds, ...fields } = parsed.data;

    await db.$transaction(async (tx) => {
      await tx.bundleOffer.update({ where: { id }, data: fields });
      if (productIds) {
        await tx.bundleOfferItem.deleteMany({ where: { offerId: id } });
        await tx.bundleOfferItem.createMany({
          data: [...new Set(productIds)].map((productId) => ({ offerId: id, productId })),
        });
      }
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.BUNDLE_UPDATED,
      targetType: "BundleOffer",
      targetId: id,
      metadata: {
        titleAr: existing.titleAr,
        wasArchived: existing.archived,
        changes: Object.keys(parsed.data),
      },
    });
    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update bundle error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "ads.bundles.delete");
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    await db.bundleOffer.delete({ where: { id } });
    void broadcastStoreUpdate({ type: "all" });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete bundle error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء الحذف" }, { status: 500 });
  }
}
