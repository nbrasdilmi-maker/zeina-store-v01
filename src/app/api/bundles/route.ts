import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  titleAr: z.string().trim().min(1).max(200),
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
  discountPercent: z.coerce.number().int().min(0).max(100).optional().default(0),
  mainProductId: z.string().optional(),
  productIds: z.array(z.string()).min(1).max(30),
});

const bundleInclude = {
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          nameAr: true,
          mainImage: true,
          price: true,
          originalPrice: true,
          stock: true,
          isActive: true,
        },
      },
    },
  },
} as const;

function isVisible(offer: {
  isActive: boolean;
  archived: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}) {
  if (!offer.isActive || offer.archived) return false;
  const now = new Date();
  if (offer.startsAt && now < offer.startsAt) return false;
  if (offer.endsAt && now > offer.endsAt) return false;
  return true;
}

export async function GET(request: NextRequest) {
  try {
    const showAll = request.nextUrl.searchParams.get("all") === "true";
    if (showAll) {
      const guard = await requirePermission(request, "manageBundles");
      if (!guard.ok) return guard.response;
    }

    const productId = request.nextUrl.searchParams.get("productId");
    const mainProductId = request.nextUrl.searchParams.get("mainProductId");
    const where: Prisma.BundleOfferWhereInput = showAll
      ? {}
      : { isActive: true, archived: false };

    const itemFilters: Prisma.BundleOfferWhereInput[] = [];
    if (productId) {
      itemFilters.push({ items: { some: { productId } } });
    }
    if (mainProductId) {
      itemFilters.push({
        items: { some: { productId: mainProductId, isPrimary: true } },
      });
    }
    if (itemFilters.length) where.AND = itemFilters;

    const offers = await db.bundleOffer.findMany({
      where,
      include: bundleInclude,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      offers: showAll ? offers : offers.filter(isVisible),
    });
  } catch (error) {
    console.error("Get bundles error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء جلب العروض" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requirePermission(request, "manageBundles");
    if (!guard.ok) return guard.response;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات العرض غير صالحة" }, { status: 400 });
    }
    const body = parsed.data;
    const uniqueIds = [...new Set(body.productIds)];

    if (body.mainProductId && !uniqueIds.includes(body.mainProductId)) {
      return NextResponse.json(
        { error: "المنتج الأساسي يجب أن يكون ضمن المنتجات المختارة" },
        { status: 400 },
      );
    }
    // توافق مع العروض القديمة: أول منتج يصبح أساسياً عند غياب التحديد.
    const primaryId = body.mainProductId ?? uniqueIds[0];

    const offer = await db.$transaction(async (tx) => {
      const created = await tx.bundleOffer.create({
        data: {
          titleAr: body.titleAr,
          title: body.title ?? null,
          descriptionAr: body.descriptionAr ?? null,
          image: body.image ?? null,
          videoUrl: body.videoUrl ?? null,
          price: body.price ?? null,
          originalPrice: body.originalPrice ?? null,
          startsAt: body.startsAt ?? null,
          endsAt: body.endsAt ?? null,
          durationType: body.durationType ?? null,
          durationValue: body.durationValue ?? null,
          discountPercent: body.discountPercent,
        },
      });
      await tx.bundleOfferItem.createMany({
        data: uniqueIds.map((productId) => ({
          offerId: created.id,
          productId,
          isPrimary: productId === primaryId,
        })),
      });
      return created;
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.BUNDLE_CREATED,
      targetType: "BundleOffer",
      targetId: offer.id,
      metadata: {
        titleAr: offer.titleAr,
        productCount: uniqueIds.length,
        mainProductId: primaryId,
        discountPercent: body.discountPercent,
      },
    });
    void broadcastStoreUpdate({ type: "all" });

    const createdWithItems = await db.bundleOffer.findUnique({
      where: { id: offer.id },
      include: bundleInclude,
    });
    return NextResponse.json({
      success: true,
      offer: createdWithItems ?? offer,
    });
  } catch (error) {
    console.error("Create bundle error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء حفظ العرض" }, { status: 500 });
  }
}
