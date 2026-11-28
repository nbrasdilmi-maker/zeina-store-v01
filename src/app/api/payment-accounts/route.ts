import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import {
  paymentAccountStore,
  toPublicPaymentAccount,
  unsealPaymentValue,
} from "@/lib/payment-accounts";

const TRANSFER_SETTING_KEY = "storefront:payment-transfer";

async function readTransferInfo(): Promise<{ name: string; phone: string } | null> {
  const setting = await db.setting.findUnique({
    where: { key: TRANSFER_SETTING_KEY },
    select: { value: true },
  });
  const plain = unsealPaymentValue(setting?.value);
  if (!plain) return null;
  try {
    const parsed = JSON.parse(plain) as { name?: unknown; phone?: unknown };
    if (typeof parsed.name !== "string" || typeof parsed.phone !== "string") return null;
    return { name: parsed.name, phone: parsed.phone };
  } catch {
    return null;
  }
}

export const dynamic = "force-dynamic";

/**
 * قراءة حسابات الدفع النشطة للعميل داخل نافذة الدفع.
 * لا تُعرض الحسابات المعطّلة، ولا أي بيانات إدارية أو سجلات تدقيق.
 */
export async function GET(request: Request) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 });
  }

  const rows = await paymentAccountStore.findMany({
    where: { isActive: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json(
    {
      accounts: rows.map(toPublicPaymentAccount),
      transferInfo: await readTransferInfo(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
