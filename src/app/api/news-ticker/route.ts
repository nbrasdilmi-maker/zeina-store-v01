import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

type TickerEntry = Awaited<ReturnType<typeof db.newsTicker.findMany>>[number];

/**
 * يرفق بيانات عرض آمنة لكل نص:
 * - targetSlug للأقسام، حتى تُبنى روابط slug مثل بقية المتجر.
 * - targetHref للإعلانات، بنفس وجهة بانر الإعلان.
 * بيانات اللوحة تبقى كما هي (targetId) — التحويل للعرض فقط،
 * لذلك النصوص القديمة المحفوظة بالمعرّف تعمل دون أي ترحيل.
 */
async function attachTargetData(entries: TickerEntry[]) {
  const categoryIdentifiers = [
    ...new Set(
      entries
        .filter((entry) => entry.targetType === "CATEGORY" && entry.targetId)
        .map((entry) => entry.targetId as string),
    ),
  ];
  const advertisementIds = [
    ...new Set(
      entries
        .filter((entry) => entry.targetType === "AD" && entry.targetId)
        .map((entry) => entry.targetId as string),
    ),
  ];

  const categories = categoryIdentifiers.length
    ? await db.category.findMany({
        where: {
          OR: [
            { id: { in: categoryIdentifiers } },
            { slug: { in: categoryIdentifiers } },
          ],
        },
        select: { id: true, slug: true },
      })
    : [];

  const advertisements = advertisementIds.length
    ? await db.advertisement.findMany({
        where: { id: { in: advertisementIds } },
        select: { id: true, link: true, productId: true },
      })
    : [];

  const slugByIdentifier = new Map<string, string>();
  for (const category of categories) {
    slugByIdentifier.set(category.id, category.slug);
    slugByIdentifier.set(category.slug, category.slug);
  }

  const advertisementById = new Map(
    advertisements.map((advertisement) => [
      advertisement.id,
      advertisement,
    ]),
  );

  return entries.map((entry) => {
    const advertisement =
      entry.targetType === "AD" && entry.targetId
        ? advertisementById.get(entry.targetId)
        : undefined;

    return {
      ...entry,
      targetSlug:
        entry.targetType === "CATEGORY" && entry.targetId
          ? (slugByIdentifier.get(entry.targetId) ?? null)
          : null,
      targetHref: advertisement
        ? advertisement.link?.trim() ||
          (advertisement.productId
            ? `/products/${advertisement.productId}`
            : "/products")
        : null,
    };
  });
}

const createSchema = z.object({
  text: z.string().trim().min(2).max(500),
  targetType: z.enum(["PRODUCT", "AD", "CATEGORY", "URL", "NONE"]).optional(),
  targetId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  order: z.coerce.number().int().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const showAll = request.nextUrl.searchParams.get("all") === "true";
    if (showAll) {
      const guard = await requirePermission(request, "manageNewsTicker");
      if (!guard.ok) return guard.response;
    }
    const entries = await db.newsTicker.findMany({
      where: showAll ? undefined : { isActive: true },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ entries: await attachTargetData(entries) });
  } catch (error) {
    console.error("News ticker GET error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء جلب الشريط" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requirePermission(request, "manageNewsTicker");
    if (!guard.ok) return guard.response;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "نص الشريط غير صالح" }, { status: 400 });
    }
    const entry = await db.newsTicker.create({
      data: {
        ...parsed.data,
        targetType: parsed.data.targetType ?? "NONE",
        targetId: parsed.data.targetId ?? null,
        isActive: parsed.data.isActive ?? true,
        order: parsed.data.order ?? 0,
      },
    });
    void broadcastStoreUpdate({ type: "all" });
    return NextResponse.json({ success: true, entry });
  } catch (error) {
    console.error("News ticker POST error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء الحفظ" }, { status: 500 });
  }
}
