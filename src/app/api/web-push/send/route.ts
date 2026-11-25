import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { sendPushToDevices } from "@/lib/web-push";
import { sendNotificationToUser } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * SEC-007 — return true only when `user` is allowed to notify `targetUserId`.
 *
 * - ADMIN: everyone.
 * - MERCHANT: only customers who already ordered one of their products.
 * - AGENT: only customers whose order is assigned to them.
 * - Any other role: nobody.
 */
async function isTargetInSenderScope(
  user: { id: string; role: string },
  targetUserId: string,
): Promise<boolean> {
  if (user.role === "ADMIN") return true;

  if (user.role === "MERCHANT") {
    const merchant = await db.merchant.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!merchant) return false;

    const related = await db.order.findFirst({
      where: {
        customerId: targetUserId,
        items: { some: { product: { merchantId: merchant.id } } },
      },
      select: { id: true },
    });
    return Boolean(related);
  }

  if (user.role === "AGENT") {
    const related = await db.order.findFirst({
      where: { customerId: targetUserId, agentId: user.id },
      select: { id: true },
    });
    return Boolean(related);
  }

  return false;
}

/**
 * POST /api/web-push/send
 * إرسال إشعار خارجي (Web Push) — ضمن نطاق المرسل فقط.
 * body: { title, body, url?, userId? }
 */
export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: "يجب تسجيل الدخول" },
        { status: 401 },
      );
    }

    const allowed = ["ADMIN", "AGENT", "MERCHANT"];
    if (!allowed.includes(user.role)) {
      return NextResponse.json(
        { error: "غير مصرح لك بإرسال الإشعارات" },
        { status: 403 },
      );
    }

    // SEC-007: bounded send rate per identity.
    const rateLimit = await checkRateLimit(`web_push_send_${user.id}`, 10, 60000);
    if (!rateLimit.allowed) {
      logSecurityEvent({
        action: "WEB_PUSH_RATE_LIMITED",
        userId: user.id,
        status: "BLOCKED",
        details: "web push send rate limit exceeded",
      });
      return NextResponse.json(
        { error: "تم تجاوز حد الإرسال، حاول لاحقاً" },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const title = String(body?.title || "زينة ستور ✨").slice(0, 120);
    const message = String(
      body?.body || "اكتشفي أحدث العروض والمنتجات الفاخرة!",
    ).slice(0, 300);
    const rawUrl = body?.url ? String(body.url) : "/";
    const url = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/";
    const targetUserId = body?.userId ? String(body.userId) : null;

    // Broadcasting to every subscriber is an admin-only operation.
    if (!targetUserId && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "الإرسال الجماعي مخصص للإدارة فقط" },
        { status: 403 },
      );
    }

    if (targetUserId) {
      const target = await db.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, isActive: true },
      });

      if (!target) {
        return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
      }

      const inScope = await isTargetInSenderScope(user, targetUserId);
      if (!inScope) {
        logSecurityEvent({
          action: "WEB_PUSH_OUT_OF_SCOPE",
          userId: user.id,
          status: "BLOCKED",
          details: `target=${targetUserId} role=${user.role}`,
        });
        return NextResponse.json(
          { error: "لا تملك صلاحية إشعار هذا المستخدم" },
          { status: 403 },
        );
      }

      // 1) الإشعار الداخلي (DB + بث لحظي)
      await sendNotificationToUser({
        userId: targetUserId,
        type: "SYSTEM" as any,
        title,
        message,
        data: { url },
      });
    }

    // 2) الإشعار الخارجي (Web Push على الأجهزة)
    const result = await sendPushToDevices(
      { title, body: message, url },
      { userId: targetUserId },
    );

    return NextResponse.json({
      success: true,
      sent: result.sent,
      failed: result.failed,
      skipped: result.skipped,
      message: result.skipped
        ? "مفاتيح VAPID غير مضبوطة — تم الإشعار الداخلي فقط"
        : `تم الإرسال إلى ${result.sent} جهاز`,
    });
  } catch (error) {
    console.error("❌ [API Error] خطأ في إرسال الإشعار:", error);
    return NextResponse.json(
      { error: "حدث خطأ داخلي أثناء إرسال الإشعار" },
      { status: 500 },
    );
  }
}
