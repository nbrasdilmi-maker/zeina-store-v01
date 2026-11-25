import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * SEC-004 — هوية التاجر الموثّقة.
 * SEC-017 — فرض حالة ملف التاجر (isApproved && isActive) مركزياً.
 *
 * verifyAuth يُعيد كائن المستخدم من قاعدة البيانات بحقل `id` (لا `userId`)،
 * ويتحقق من isVerified/isActive. لا نثق بأي معرّف تاجر قادم من العميل،
 * ولا نستخدم findFirst بشرط قد يكون undefined.
 */
export type MerchantAuthResult =
  | {
      ok: true;
      userId: string;
      merchant: any;
    }
  | { ok: false; response: NextResponse };

export interface MerchantAuthOptions {
  /**
   * استثناء ضيّق: يُسمح فقط لـ GET /api/merchant/info وGET /api/merchant/settings
   * للتاجر غير المعتمد/الموقوف بقراءة حالته. لا يُسمح به لأي عملية كتابة.
   */
  allowInactiveForRead?: boolean;
}

export async function requireMerchant(
  request: NextRequest,
  options: MerchantAuthOptions = {},
): Promise<MerchantAuthResult> {
  const user = await verifyAuth(request);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "غير مصرح" },
        { status: 401 },
      ),
    };
  }

  if (user.role !== "MERCHANT") {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "هذه الميزة للتاجر فقط" },
        { status: 403 },
      ),
    };
  }

  // userId في Merchant فريد ⇒ findUnique يمنع إرجاع "أول تاجر" عند غياب القيمة.
  const merchant = await db.merchant.findUnique({
    where: { userId: user.id },
    include: {
      user: { select: { id: true, email: true, name: true, phone: true } },
    },
  });

  if (!merchant) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "لم يتم العثور على بيانات التاجر" },
        { status: 404 },
      ),
    };
  }

  // SEC-017: ملف التاجر غير المعتمد أو الموقوف لا يكمل أي عملية،
  // إلا قراءة حالته عبر GET info/settings عند طلب الاستثناء صراحةً.
  if (!merchant.isApproved || !merchant.isActive) {
    const readOnlyStatus =
      options.allowInactiveForRead === true && request.method === "GET";
    if (!readOnlyStatus) {
      const error = !merchant.isApproved
        ? "لم تتم الموافقة على حساب التاجر بعد"
        : "تم إيقاف حساب التاجر";
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, error },
          { status: 403 },
        ),
      };
    }
  }

  return { ok: true, userId: user.id, merchant };
}
