import { NextRequest, NextResponse } from "next/server";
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
  productIds: z.array(z.string()).min(1).max(30),
});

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

    const offers = await db.bundleOffer.findMany({
      where: showAll ? undefined : { isActive: true, archived: false },
      include: {
        items: {
          include: {
            product: {
              select: { id: true, nameAr: true, mainImage: true, price: true },
            },
          },
        },
      },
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
        },
      });
      await tx.bundleOfferItem.createMany({
        data: uniqueIds.map((productId) => ({ offerId: created.id, productId })),
      });
      return created;
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.BUNDLE_CREATED,
      targetType: "BundleOffer",
      targetId: offer.id,
      metadata: { titleAr: offer.titleAr, productCount: uniqueIds.length },
    });
    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({ success: true, offer });
  } catch (error) {
    console.error("Create bundle error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء حفظ العرض" }, { status: 500 });
  }
}
