import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * SEC-005 — هوية كاتب المنتجات الموثّقة.
 *
 * الدور يُقرأ من قاعدة البيانات عبر verifyAuth (findUnique على User)،
 * وليس من التوكن ولا من جسم الطلب.
 *
 * المسموح له بكتابة المنتجات وفق تصميم المتجر متعدد التجار:
 * - ADMIN: كل المنتجات.
 * - MERCHANT: منتجات متجره فقط (merchantId من ملف التاجر المرتبط بالمستخدم).
 * - AGENT: المنتجات المسندة إليه فقط (agentId = user.id).
 * بقية الأدوار (CUSTOMER / DELIVERY_AGENT / GUEST) ممنوعة.
 */
export type ProductWriter =
  | {
      ok: true;
      userId: string;
      role: "ADMIN" | "AGENT" | "MERCHANT";
      merchantId: string | null;
      isAdmin: boolean;
    }
  | { ok: false; response: NextResponse };

function deny(message: string, status: number): ProductWriter {
  return { ok: false, response: NextResponse.json({ error: message }, { status }) };
}

export async function resolveProductWriter(
  request: NextRequest,
): Promise<ProductWriter> {
  const user = await verifyAuth(request);
  if (!user) return deny("غير مصرح", 401);

  if (user.role !== "ADMIN" && user.role !== "AGENT" && user.role !== "MERCHANT") {
    return deny("غير مصرح بتعديل المنتجات", 403);
  }

  let merchantId: string | null = null;
  if (user.role === "MERCHANT") {
    const merchant = await db.merchant.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!merchant) return deny("لم يتم العثور على بيانات التاجر", 403);
    merchantId = merchant.id;
  }

  return {
    ok: true,
    userId: user.id,
    role: user.role,
    merchantId,
    isAdmin: user.role === "ADMIN",
  };
}

type WritableProduct = { merchantId: string | null; agentId: string | null };

/**
 * يعيد استجابة 403 إذا لم يكن الكاتب مالكاً للمنتج، أو null إذا كان مخوّلاً.
 * ADMIN يمر دائماً؛ MERCHANT يمر بمنتجات متجره؛ AGENT بمنتجات مسندة إليه.
 */
export function ownershipError(
  writer: Extract<ProductWriter, { ok: true }>,
  product: WritableProduct,
): NextResponse | null {
  if (writer.isAdmin) return null;
  if (writer.role === "MERCHANT") {
    return product.merchantId === writer.merchantId
      ? null
      : NextResponse.json({ error: "لا تملك صلاحية هذا المنتج" }, { status: 403 });
  }
  if (writer.role === "AGENT") {
    return product.agentId === writer.userId
      ? null
      : NextResponse.json({ error: "لا تملك صلاحية هذا المنتج" }, { status: 403 });
  }
  return NextResponse.json({ error: "لا تملك صلاحية هذا المنتج" }, { status: 403 });
}
