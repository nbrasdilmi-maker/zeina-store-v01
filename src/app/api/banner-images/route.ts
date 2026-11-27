import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

const saveSchema = z.object({
  bannerId: z.string().min(1),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        mark: z.coerce.number().int().min(1).nullable(),
      }),
    )
    .max(50),
});

/** صور استوديو البنر — الحفظ ينشئ/يحدّث العلامات ويحذف ما أُزيل من القائمة. */
export async function GET(request: NextRequest) {
  const bannerId = request.nextUrl.searchParams.get("bannerId");
  const images = await db.bannerImage.findMany({
    where: bannerId ? { bannerId } : undefined,
    orderBy: [{ mark: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json({ images });
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requirePermission(request, "manageBanners");
    if (!guard.ok) return guard.response;

    const parsed = saveSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات الصور غير صالحة" }, { status: 400 });
    }

    const { bannerId, images } = parsed.data;
    const banner = await db.heroBanner.findUnique({
      where: { id: bannerId },
      select: { id: true, maxImages: true },
    });
    if (!banner) {
      return NextResponse.json({ error: "البنر غير موجود" }, { status: 404 });
    }

    const marked = images.filter((image) => image.mark !== null);
    if (marked.length > banner.maxImages) {
      return NextResponse.json(
        { error: `لا يمكن تحديد أكثر من ${banner.maxImages} صورة لهذا البنر` },
        { status: 400 },
      );
    }
    const marks = marked.map((image) => image.mark as number);
    if (new Set(marks).size !== marks.length) {
      return NextResponse.json(
        { error: "رقم العلامة يجب أن يكون فريداً لكل صورة" },
        { status: 400 },
      );
    }

    // إعادة بناء سجلات البنر فقط — ملفات الوسائط نفسها تبقى في التخزين.
    await db.$transaction([
      db.bannerImage.deleteMany({ where: { bannerId } }),
      db.bannerImage.createMany({
        data: images.map((image) => ({
          url: image.url,
          mark: image.mark,
          bannerId,
        })),
      }),
    ]);

    void broadcastStoreUpdate({ type: "banners" });
    return NextResponse.json({ success: true, count: images.length });
  } catch (error) {
    console.error("Save banner images error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}
