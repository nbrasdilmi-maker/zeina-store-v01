import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAnyPermission } from "@/lib/admin-api";
import {
  GOVERNORATE_ACCESS_KEYS,
  GOVERNORATE_CREATE_KEYS,
} from "@/lib/governorate-access";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

const createGovernorateSchema = z.strictObject({
  name: z.string().trim().min(1, "الاسم الإنجليزي مطلوب").max(80),
  nameAr: z.string().trim().min(1, "الاسم العربي مطلوب").max(80),
  deliveryFee: z.coerce
    .number()
    .min(0, "رسوم التوصيل لا يمكن أن تكون سالبة")
    .max(1_000_000, "رسوم التوصيل غير واقعية"),
  isActive: z.boolean().optional(),
});

/**
 * القائمة العامة: المحافظات النشطة فقط (تستخدمها صفحة الدفع).
 * مع `?all=true`: القائمة الكاملة للإدارة/الموظف المصرّح له، وتتطلب صلاحية عرض.
 */
export async function GET(request: NextRequest) {
  try {
    const showAll = request.nextUrl.searchParams.get("all") === "true";

    if (showAll) {
      const guard = await requireAnyPermission(request, [
        ...GOVERNORATE_ACCESS_KEYS,
      ]);
      if (!guard.ok) return guard.response;
    }

    const governorates = await db.governorate.findMany({
      where: showAll ? undefined : { isActive: true },
      orderBy: { nameAr: "asc" },
      select: {
        id: true,
        name: true,
        nameAr: true,
        deliveryFee: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { orders: true } },
      },
    });

    return NextResponse.json({ success: true, governorates });
  } catch (error) {
    console.error("Fetch governorates error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}

/** إضافة محافظة جديدة — بأي صلاحية تسمح بالإنشاء (أو الوصول الكامل). */
export async function POST(request: NextRequest) {
  try {
    const guard = await requireAnyPermission(request, [
      ...GOVERNORATE_CREATE_KEYS,
    ]);
    if (!guard.ok) return guard.response;

    const parsed = createGovernorateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "يرجى إدخال الاسم بالعربية والإنجليزية ورسوم توصيل صحيحة (صفر للمجاني)",
        },
        { status: 400 },
      );
    }

    const { name, nameAr, deliveryFee, isActive = true } = parsed.data;

    const exists = await db.governorate.findFirst({
      where: {
        OR: [{ name: { equals: name, mode: "insensitive" } }, { nameAr }],
      },
      select: { id: true },
    });
    if (exists) {
      return NextResponse.json(
        { error: "هذه المحافظة موجودة مسبقاً" },
        { status: 400 },
      );
    }

    const governorate = await db.governorate.create({
      data: { name, nameAr, deliveryFee, isActive },
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.GOVERNORATE_CREATED,
      targetType: "Governorate",
      targetId: governorate.id,
      metadata: { name, nameAr, deliveryFee, isActive },
    });
    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({ success: true, governorate });
  } catch (error) {
    console.error("Create governorate error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}
