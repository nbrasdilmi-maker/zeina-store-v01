import { getTrustedClientIp } from "@/lib/client-ip";
import { rotateRefreshToken } from "@/lib/session";
import { checkRateLimit, ACCOUNT_DISABLED_MESSAGE } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const refreshSchema = z.object({
  refreshToken: z.string().min(10, "refresh token مطلوب"),
});

const STATUS: Record<string, number> = {
  invalid: 400,
  revoked: 401,
  expired: 401,
  idle_expired: 401,
  reuse_detected: 401,
  user_inactive: 403,
};

const MESSAGE: Record<string, string> = {
  invalid: "رمز التحديث غير صالح",
  revoked: "تم إلغاء هذه الجلسة",
  expired: "انتهت صلاحية الجلسة — سجّل الدخول مجدداً",
  idle_expired: "انتهت الجلسة بسبب عدم النشاط — سجّل الدخول مجدداً",
  reuse_detected: "تم اكتشاف استخدام غير اعتيادي — أُلغيت جميع جلسات هذا الجهاز",
  user_inactive: ACCOUNT_DISABLED_MESSAGE,
};

/** POST /api/auth/refresh — تدويرRefresh Token مع كشف إعادة الاستخدام. */
export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || "unknown";

  // SEC-029: حدّ مخصّص للتحديث — يمنع تخمين refresh tokens.
  const limit = await checkRateLimit(`refresh_ip:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "تم تجاوز حد طلبات التحديث" },
      { status: 429 },
    );
  }

  try {
    const cookieToken = request.cookies.get("refresh_token")?.value;
    let refreshToken = cookieToken;
    if (!refreshToken) {
      const body = await request.json().catch(() => ({}));
      const parsed = refreshSchema.safeParse(body);
      if (parsed.success) refreshToken = parsed.data.refreshToken;
    }
    if (!refreshToken) {
      return NextResponse.json({ error: "رمز التحديث غير موجود" }, { status: 400 });
    }
    const result = await rotateRefreshToken(refreshToken, { ip, userAgent });

    if (!result.ok) {
      return NextResponse.json(
        { error: MESSAGE[result.reason] || "تعذر تحديث الجلسة", reason: result.reason },
        { status: STATUS[result.reason] || 401 },
      );
    }

    // SEC: التوكنات تُرسل في كوكيات HttpOnly فقط — لا تُعاد في جسم الرد.
    const response = NextResponse.json({
      success: true,
      sessionId: result.sessionId,
      refreshExpiresAt: result.refreshExpiresAt,
      accessExpiresIn: result.accessExpiresIn,
    });
    response.cookies.set("access_token", result.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: result.accessExpiresIn,
    });
    response.cookies.set("refresh_token", result.refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.max(1, Math.floor((new Date(result.refreshExpiresAt).getTime() - Date.now()) / 1000)),
    });
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
    }
    console.error("Refresh error:", error);
    return NextResponse.json({ error: "تعذر تحديث الجلسة" }, { status: 500 });
  }
}
