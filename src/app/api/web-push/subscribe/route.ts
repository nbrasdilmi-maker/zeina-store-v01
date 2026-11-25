import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { logSecurityEvent } from "@/lib/security";
import { getTrustedClientIp } from "@/lib/client-ip";

export const dynamic = "force-dynamic";

const MAX_ENDPOINT_LENGTH = 1024;
const MAX_KEY_LENGTH = 512;
const ENDPOINT_FINGERPRINT_RE = /^[a-f0-9]{64}$/;

/** بصمة SHA-256 لعنوان الجهاز — تُستخدم للتحقق من هذا الجهاز دون كشف العنوان. */
function endpointFingerprint(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex");
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * GET /api/web-push/subscribe?h=<sha256(endpoint)> — حالة اشتراك هذا الجهاز.
 * لا نكشف عنوان الجهاز؛ نرسل بصمته فقط ونقارنها داخل الخادم.
 * `subscribed=false` تعني أن هذا الجهاز غير مسجّل للحساب الحالي (حتى لو كان
 * للحساب أجهزة أخرى) ⇒ يستطيع الزر إظهار نفسه من جديد.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { subscribed: false, authenticated: false },
        { status: 401 },
      );
    }

    const fingerprint = (
      request.nextUrl.searchParams.get("h") || ""
    ).toLowerCase();

    const subscriptions = await db.pushSubscription.findMany({
      where: { userId: user.id },
      select: { endpoint: true },
    });

    const subscribed = ENDPOINT_FINGERPRINT_RE.test(fingerprint)
      ? subscriptions.some(
          (item) => endpointFingerprint(item.endpoint) === fingerprint,
        )
      : false;

    return NextResponse.json({
      subscribed,
      devices: subscriptions.length,
      authenticated: true,
    });
  } catch (error) {
    console.error("❌ [API Error] خطأ في قراءة حالة الاشتراك:", error);
    return NextResponse.json(
      { error: "حدث خطأ داخلي أثناء قراءة حالة الاشتراك" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/web-push/subscribe — SEC-008
 * حفظ اشتراك جهاز المستخدم لاستقبال الإشعارات الخارجية.
 * الاشتراك مرتبط دائماً بالمالك المسجّل، ولا يمكن الاستيلاء على endpoint مملوك.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: "يجب تسجيل الدخول لتفعيل الإشعارات" },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));

    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
    const p256dh = typeof body?.keys?.p256dh === "string" ? body.keys.p256dh : "";
    const auth = typeof body?.keys?.auth === "string" ? body.keys.auth : "";

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "بيانات الاشتراك غير مكتملة" },
        { status: 400 },
      );
    }

    if (
      endpoint.length > MAX_ENDPOINT_LENGTH ||
      p256dh.length > MAX_KEY_LENGTH ||
      auth.length > MAX_KEY_LENGTH ||
      !isHttpsUrl(endpoint)
    ) {
      return NextResponse.json(
        { error: "بيانات الاشتراك غير صالحة" },
        { status: 400 },
      );
    }

    const existing = await db.pushSubscription.findUnique({ where: { endpoint } });

    // جهاز مشترك (متصفح واحد لحسابين): بعد تسجيل الخروج والدخول بحساب آخر
    // ننقل ملكية عنوان الجهاز للحساب الحالي بدل رفض الطلب نهائياً (كان 403).
    // العنوان + مفاتيح التشفير لا تُسلِّم إشعارات حسابٍ لطرفٍ آخر؛ الإشعارات
    // تبقى مشفّرة لمفتاح المتصفح صاحب الجهاز، والانتقال يُسجَّل أمنياً.
    if (existing && existing.userId && existing.userId !== user.id) {
      logSecurityEvent({
        action: "WEB_PUSH_REBIND",
        status: "success",
        userId: user.id,
        email: user.email,
        ip: getTrustedClientIp(request),
        userAgent: request.headers.get("user-agent") || undefined,
        details: `endpoint=${endpointFingerprint(endpoint).slice(0, 16)}… previousUser=${existing.userId}`,
      });

      const rebound = await db.pushSubscription.update({
        where: { id: existing.id },
        data: { p256dh, auth, userId: user.id },
      });

      return NextResponse.json(
        {
          success: true,
          rebound: true,
          message: "تم ربط هذا الجهاز بالحساب الحالي",
          id: rebound.id,
        },
        { status: 200 },
      );
    }

    const subscription = existing
      ? await db.pushSubscription.update({
          where: { id: existing.id },
          data: { p256dh, auth, userId: user.id },
        })
      : await db.pushSubscription.create({
          data: { endpoint, p256dh, auth, userId: user.id },
        });

    return NextResponse.json(
      {
        success: true,
        message: "تم حفظ بيانات الجهاز بنجاح",
        id: subscription.id,
      },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    console.error("❌ [API Error] خطأ في حفظ الاشتراك:", error);
    return NextResponse.json(
      { error: "حدث خطأ داخلي أثناء حفظ الاشتراك" },
      { status: 500 },
    );
  }
}

/** DELETE — إلغاء اشتراك الجهاز (للمالك فقط) */
export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
    if (!endpoint) {
      return NextResponse.json({ error: "endpoint مطلوب" }, { status: 400 });
    }

    const existing = await db.pushSubscription.findUnique({ where: { endpoint } });

    // A non-owner must not learn whether somebody else's endpoint exists.
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "الاشتراك غير موجود" }, { status: 404 });
    }

    await db.pushSubscription.delete({ where: { id: existing.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("❌ فشل إلغاء الاشتراك:", error);
    return NextResponse.json({ error: "فشل إلغاء الاشتراك" }, { status: 500 });
  }
}
