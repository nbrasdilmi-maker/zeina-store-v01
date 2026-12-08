import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  verifyPassword,
  hashPassword,
  sanitizeString,
  checkRateLimit,
  recordFailedAttempt,
  clearRateLimit,
  clearFailedAttempt,
  getFailedAttemptState,
  logSecurityEvent,
  sanitizeInput,
  ACCOUNT_DISABLED_MESSAGE,
} from "@/lib/security";
import { generateAuthTokens } from "@/lib/auth";
import { getAccessTtlSeconds, getAbsoluteTtlSeconds } from "@/lib/session";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email("البريد الإلكتروني غير صحيح"),
  password: z.string().min(1, "كلمة المرور مطلوبة"),
});

/**
 * POST /api/auth/login
 * Secure login with:
 * - Rate limiting
 * - Password verification with bcrypt
 * - JWT session management
 * - Security logging
 */
export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || "unknown";

  try {
    const body = await request.json();

    // Validate input
    const validatedData = loginSchema.parse(body);

    // Sanitize email
    const sanitizedEmail = sanitizeInput(validatedData.email.toLowerCase());

    // Check rate limit by IP and email
    const ipRateLimit = await checkRateLimit(ip, 40);
    const emailRateLimit = await checkRateLimit(sanitizedEmail);

    if (!ipRateLimit.allowed) {
      logSecurityEvent({
        action: "LOGIN_BLOCKED_IP",
        ip,
        email: sanitizedEmail,
        userAgent,
        status: "BLOCKED",
        details: "IP rate limit exceeded",
      });

      return NextResponse.json(
        {
          error: ipRateLimit.message || "تم حظر الوصول مؤقتاً",
          lockedUntil: ipRateLimit.lockedUntil,
        },
        { status: 429 },
      );
    }

    if (!emailRateLimit.allowed) {
      logSecurityEvent({
        action: "LOGIN_BLOCKED_EMAIL",
        ip,
        email: sanitizedEmail,
        userAgent,
        status: "BLOCKED",
        details: "Email rate limit exceeded",
      });

      return NextResponse.json(
        {
          error: emailRateLimit.message || "تم حظر الحساب مؤقتاً",
          lockedUntil: emailRateLimit.lockedUntil,
        },
        { status: 429 },
      );
    }

    // قفل المحاولات الفاشلة: لا نتحقق من كلمة المرور أصلاً أثناء القفل.
    const [ipState, emailState] = await Promise.all([
      getFailedAttemptState(ip, 40),
      getFailedAttemptState(sanitizedEmail),
    ]);
    if (ipState.locked || emailState.locked) {
      const retryAfter = Math.max(
        ipState.retryAfterSeconds,
        emailState.retryAfterSeconds,
      );
      logSecurityEvent({
        action: "LOGIN_LOCKED",
        ip,
        email: sanitizedEmail,
        userAgent,
        status: "BLOCKED",
        details: "Failed-attempt lockout",
      });
      return NextResponse.json(
        {
          error: "محاولات فاشلة كثيرة. حاولي بعد قليل",
          lockedUntil: new Date(Date.now() + retryAfter * 1000).toISOString(),
        },
        { status: 429 },
      );
    }

    // Find user
    const user = await db.user.findUnique({
      where: { email: sanitizedEmail },
    });

    // Use generic error message to prevent user enumeration
    const genericError = "البريد الإلكتروني أو كلمة المرور غير صحيحة";

    if (!user) {
      await recordFailedAttempt(ip, 40);
      await recordFailedAttempt(sanitizedEmail);

      logSecurityEvent({
        action: "LOGIN_FAILED_USER_NOT_FOUND",
        ip,
        email: sanitizedEmail,
        userAgent,
        status: "FAILURE",
      });

      return NextResponse.json({ error: genericError }, { status: 401 });
    }

    // Check if user is active
    if (!user.isActive) {
      logSecurityEvent({
        action: "LOGIN_FAILED_INACTIVE",
        userId: user.id,
        email: sanitizedEmail,
        ip,
        userAgent,
        status: "FAILURE",
        details: "Account is deactivated",
      });

      return NextResponse.json(
        { error: ACCOUNT_DISABLED_MESSAGE },
        { status: 403 },
      );
    }

    // Verify password using bcrypt
    let isValidPassword = await verifyPassword(
      validatedData.password,
      user.password,
    );

    // ZS-04 توافق خلفي: حسابات سُجّلت وكلمة مرورها مهرّبة بالخطأ قبل الإصلاح —
    // عند فشل التحقق الأول فقط جرّب الصيغة المهرّبة مرة واحدة ثم رقِّ التجزئة.
    if (!isValidPassword) {
      const legacyPassword = sanitizeString(validatedData.password);
      if (
        legacyPassword !== validatedData.password &&
        (await verifyPassword(legacyPassword, user.password))
      ) {
        isValidPassword = true;
        await db.user.update({
          where: { id: user.id },
          data: { password: await hashPassword(validatedData.password) },
        });
      }
    }

    if (!isValidPassword) {
      await recordFailedAttempt(ip, 40);
      await recordFailedAttempt(sanitizedEmail);

      logSecurityEvent({
        action: "LOGIN_FAILED_WRONG_PASSWORD",
        userId: user.id,
        email: sanitizedEmail,
        ip,
        userAgent,
        status: "FAILURE",
      });

      return NextResponse.json({ error: genericError }, { status: 401 });
    }

    // Check if email is verified
    if (!user.isVerified) {
      return NextResponse.json(
        {
          error: "يرجى التحقق من بريدك الإلكتروني أولاً",
          needsVerification: true,
          userId: user.id,
        },
        { status: 403 },
      );
    }

    // Clear rate limits and failed-attempt counters on successful login
    await Promise.all([
      clearRateLimit(ip),
      clearRateLimit(sanitizedEmail),
      clearFailedAttempt(ip),
      clearFailedAttempt(sanitizedEmail),
    ]);

    // Generate tokens bound to a tracked device session
    const tokens = await generateAuthTokens(user, {
      ip,
      userAgent,
      deviceLabel: userAgent.length > 60 ? userAgent.slice(0, 60) : undefined,
    });

    // Log successful login
    logSecurityEvent({
      action: "LOGIN_SUCCESS",
      userId: user.id,
      email: user.email,
      ip,
      userAgent,
      status: "SUCCESS",
    });

    // SEC: التوكن يُرسل في كوكي HttpOnly فقط — لا يُعاد في جسم الرد كي لا يقرأه أي XSS.
    const { password: _, ...userWithoutPassword } = user;

    const response = NextResponse.json({
      success: true,
      message: "تم تسجيل الدخول بنجاح",
      user: userWithoutPassword,
      sessionId: tokens.sessionId,
    });

    // SEC-GUIDE 1: Access token أيضاً في كوكي HttpOnly — لا localStorage إطلاقاً.
    response.cookies.set("access_token", tokens.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: getAccessTtlSeconds(user.role),
    });
    // Refresh token في كوكي HttpOnly — غير قابل للقراءة من JavaScript (حماية XSS).
    response.cookies.set("refresh_token", tokens.refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: getAbsoluteTtlSeconds(user.role),
    });
    return response;
  } catch (error) {
    console.error("Login error:", error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || "خطأ في البيانات المرسلة" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "حدث خطأ أثناء تسجيل الدخول" },
      { status: 500 },
    );
  }
}
