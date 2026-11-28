import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateSchema = z
  .strictObject({
    text: z.string().trim().min(2).max(500).optional(),
    targetType: z.enum(["PRODUCT", "AD", "CATEGORY", "URL", "NONE"]).optional(),
    targetId: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
    order: z.coerce.number().int().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

export async function PUT(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "ads.ticker.update");
    if (!guard.ok) return guard.response;
    const { id } = await context.params;
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
    }
    const entry = await db.newsTicker.update({
      where: { id },
      data: parsed.data,
    });
    void broadcastStoreUpdate({ type: "all" });
    return NextResponse.json({ success: true, entry });
  } catch (error) {
    console.error("News ticker PUT error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requirePermission(request, "ads.ticker.delete");
    if (!guard.ok) return guard.response;
    const { id } = await context.params;
    await db.newsTicker.delete({ where: { id } });
    void broadcastStoreUpdate({ type: "all" });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("News ticker DELETE error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء الحذف" }, { status: 500 });
  }
}
