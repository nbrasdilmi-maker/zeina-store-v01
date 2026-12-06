import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { deleteUnusedMedia } from "@/lib/media-deletion";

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
    discountPercent: z.coerce.number().int().min(0).max(100).optional(),
    mainProductId: z.string().optional(),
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
    const { productIds, mainProductId, ...fields } = parsed.data;

    let existingItems: Array<{ productId: string; isPrimary: boolean }> = [];
    if (productIds || mainProductId) {
      existingItems = await db.bundleOfferItem.findMany({
        where: { offerId: id },
        select: { productId: true, isPrimary: true },
      });
    }

    const targetIds = productIds
      ? [...new Set(productIds)]
      : existingItems.map((item) => item.productId);

    if (mainProductId && !targetIds.includes(mainProductId)) {
      return NextResponse.json(
        { error: "المنتج الأساسي يجب أن يكون ضمن منتجات العرض" },
        { status: 400 },
      );
    }

    const currentPrimaryId = existingItems.find((item) => item.isPrimary)?.productId;
    const primaryId =
      mainProductId ??
      (currentPrimaryId && targetIds.includes(currentPrimaryId)
        ? currentPrimaryId
        : targetIds[0]);

    await db.$transaction(async (tx) => {
      await tx.bundleOffer.update({ where: { id }, data: fields });
      if (productIds) {
        await tx.bundleOfferItem.deleteMany({ where: { offerId: id } });
        await tx.bundleOfferItem.createMany({
          data: targetIds.map((productId) => ({
            offerId: id,
            productId,
            isPrimary: productId === primaryId,
          })),
        });
      } else if (mainProductId) {
        await tx.bundleOfferItem.updateMany({
          where: { offerId: id },
          data: { isPrimary: false },
        });
        await tx.bundleOfferItem.update({
          where: {
            offerId_productId: { offerId: id, productId: mainProductId },
          },
          data: { isPrimary: true },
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
    const existing = await db.bundleOffer.findUnique({
      where: { id },
      select: { titleAr: true, image: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "العرض غير موجود" }, { status: 404 });
    }

    await db.bundleOffer.delete({ where: { id } });
    const cleanup = await deleteUnusedMedia([existing.image]);
    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.BUNDLE_DELETED,
      targetType: "BundleOffer",
      targetId: id,
      metadata: {
        titleAr: existing.titleAr,
        deletedFiles: cleanup.deleted.length,
        skippedFiles: cleanup.skipped.length,
      },
    });
    void broadcastStoreUpdate({ type: "all" });
    return NextResponse.json({ success: true, deletedFiles: cleanup.deleted.length });
  } catch (error) {
    console.error("Delete bundle error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء الحذف" }, { status: 500 });
  }
}
