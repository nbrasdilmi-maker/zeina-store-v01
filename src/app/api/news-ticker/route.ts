import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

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
    return NextResponse.json({ entries });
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
