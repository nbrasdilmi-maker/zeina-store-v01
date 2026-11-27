import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAnyPermission } from "@/lib/admin-api";
import {
  GOVERNORATE_DELETE_KEYS,
  GOVERNORATE_UPDATE_KEYS,
} from "@/lib/governorate-access";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateGovernorateSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(80).optional(),
    nameAr: z.string().trim().min(1).max(80).optional(),
    deliveryFee: z.coerce
      .number()
      .min(0, "رسوم التوصيل لا يمكن أن تكون سالبة")
      .max(1_000_000, "رسوم التوصيل غير واقعية")
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "لا توجد بيانات للتحديث",
  });

async function findGovernorate(id: string) {
  return db.governorate.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      nameAr: true,
      deliveryFee: true,
      isActive: true,
      _count: { select: { orders: true } },
    },
  });
}

/** تعديل اسم المحافظة أو رسومها أو حالتها (إظهار/إخفاء). */
export async function PUT(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requireAnyPermission(request, [
      ...GOVERNORATE_UPDATE_KEYS,
    ]);
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const existing = await findGovernorate(id);
    if (!existing) {
      return NextResponse.json({ error: "المحافظة غير موجودة" }, { status: 404 });
    }

    const parsed = updateGovernorateSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات التحديث غير صالحة" },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const duplicate = await db.governorate.findFirst({
      where: {
        id: { not: id },
        OR: [
          ...(data.name
            ? [{ name: { equals: data.name, mode: "insensitive" as const } }]
            : []),
          ...(data.nameAr ? [{ nameAr: data.nameAr }] : []),
        ],
      },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: "الاسم مستخدم لمحافظة أخرى" },
        { status: 400 },
      );
    }

    const governorate = await db.governorate.update({
      where: { id },
      data,
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.GOVERNORATE_UPDATED,
      targetType: "Governorate",
      targetId: id,
      metadata: {
        before: {
          name: existing.name,
          nameAr: existing.nameAr,
          deliveryFee: existing.deliveryFee,
          isActive: existing.isActive,
        },
        after: data,
      },
    });
    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({ success: true, governorate });
  } catch (error) {
    console.error("Update governorate error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}

/**
 * حذف آمن: المحافظة المرتبطة بطلبات تُوقَف فقط (لا تُحذف) كي لا ينكسر سجل الطلبات.
 * غير المرتبطة تُحذف نهائياً.
 */
export async function DELETE(request: NextRequest, context: RouteParams) {
  try {
    const guard = await requireAnyPermission(request, [
      ...GOVERNORATE_DELETE_KEYS,
    ]);
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const existing = await findGovernorate(id);
    if (!existing) {
      return NextResponse.json({ error: "المحافظة غير موجودة" }, { status: 404 });
    }

    const linkedOrders = existing._count.orders;
    if (linkedOrders > 0) {
      await db.governorate.update({
        where: { id },
        data: { isActive: false },
      });
    } else {
      await db.governorate.delete({ where: { id } });
    }

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.GOVERNORATE_DELETED,
      targetType: "Governorate",
      targetId: id,
      metadata: {
        nameAr: existing.nameAr,
        linkedOrders,
        outcome: linkedOrders > 0 ? "DEACTIVATED" : "DELETED",
      },
    });
    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({
      success: true,
      outcome: linkedOrders > 0 ? "deactivated" : "deleted",
    });
  } catch (error) {
    console.error("Delete governorate error:", error);
    return NextResponse.json({ error: "حدث خطأ في السيرفر" }, { status: 500 });
  }
}
