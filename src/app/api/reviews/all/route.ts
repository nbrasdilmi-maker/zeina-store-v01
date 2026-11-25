import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * قراءة عامة لأحدث التقييمات النشطة عبر كل المنتجات.
 * نقطة جديدة منفصلة — لا تغيّر سلوك /api/reviews القائم.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const reviews = await db.review.findMany({
      where: { isActive: true },
      include: {
        user: { select: { name: true } },
        product: { select: { nameAr: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({ reviews });
  } catch (error) {
    console.error("[reviews/all] فشل جلب التقييمات:", error);
    return NextResponse.json(
      { error: "تعذّر جلب التقييمات" },
      { status: 500 },
    );
  }
}
