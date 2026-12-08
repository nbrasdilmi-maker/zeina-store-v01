import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

/** مسار المرتجع الواحد: GET/PATCH /api/admin/accounting/returns/:id */
export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const schema = z.strictObject({ status: z.literal("REFUNDED") });

/** تحويل المرتجع إلى مسترد: يُعاد المخزون مرة واحدة فقط. */
export async function PATCH(request: NextRequest, context: RouteParams) {
  const guard = await requirePermission(request, "manageExpenses");
  if (!guard.ok) return guard.response;

  const limit = await checkRateLimit(`return_write_${guard.user.id}`, 20, 60000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "RETURN_STEP_UP_REQUIRED",
      userId: guard.user.id,
      status: "BLOCKED",
    });
    return NextResponse.json(
      { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
      { status: 403 },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "عملية غير صالحة" }, { status: 400 });
  }

  const { id } = await context.params;

  try {
    const record = await db.$transaction(async (tx) => {
      const existing = await tx.orderReturn.findUnique({
        where: { id },
        select: { id: true, orderId: true, status: true },
      });
      if (!existing) throw new HttpError("المرتجع غير موجود", 404);
      if (existing.status === "REFUNDED") {
        throw new HttpError("تم استرداد هذا المرتجع مسبقاً", 409);
      }

      await tx.orderReturn.update({
        where: { id },
        data: { status: "REFUNDED" },
      });

      const items = await tx.orderItem.findMany({
        where: { orderId: existing.orderId },
        select: { productId: true, quantity: true },
      });
      for (const item of items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }

      return existing;
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.RETURN_REFUNDED,
      targetType: "OrderReturn",
      targetId: id,
      metadata: { orderId: record.orderId, restocked: true },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Refund error:", error);
    return NextResponse.json({ error: "حدث خطأ أثناء الاسترداد" }, { status: 500 });
  }
}
