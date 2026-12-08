import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyCode, createVerificationCode } from "@/lib/auth";
import { 
  checkRateLimit, 
  recordFailedAttempt,
  getFailedAttemptState,
  clearFailedAttempt,
  logSecurityEvent,
  sanitizeInput 
} from "@/lib/security";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from "@/lib/email";
import { z } from "zod";

const verifySchema = z.object({
  userId: z.string().min(1, "معرف المستخدم مطلوب"),
  code: z.string().length(6, "الكود يجب أن يكون 6 أرقام"),
  type: z.enum(["EMAIL_VERIFICATION", "PASSWORD_RESET"]).default("EMAIL_VERIFICATION"),
});

/**
 * POST /api/auth/verify
 * Verify email or reset password code
 */
export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || "unknown";

  try {
    const body = await request.json();
    const validatedData = verifySchema.parse(body);
    
    const sanitizedUserId = sanitizeInput(validatedData.userId);
    const sanitizedCode = sanitizeInput(validatedData.code);

    // Check rate limit for verification attempts
    const rateLimitResult = await checkRateLimit(`verify_${sanitizedUserId}_${ip}`);
    if (!rateLimitResult.allowed) {
      logSecurityEvent({
        action: "VERIFY_BLOCKED",
        userId: sanitizedUserId,
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Rate limit exceeded",
      });

      return NextResponse.json(
        { 
          error: rateLimitResult.message || "تم تجاوز عدد المحاولات المسموحة",
          lockedUntil: rateLimitResult.lockedUntil,
        },
        { status: 429 }
      );
    }

    const attempts = await getFailedAttemptState(`verify_${sanitizedUserId}_${ip}`);
    if (attempts.locked) {
      return NextResponse.json(
        { error: "محاولات فاشلة كثيرة. حاولي بعد قليل" },
        { status: 429 }
      );
    }

    // ZS-18: عدّاد لكل مستخدم بغض النظر عن الـIP — تبديل العناوين لا يصفّر العدّاد
    const userAttempts = await getFailedAttemptState(`verify_user_${sanitizedUserId}`, 8);
    if (userAttempts.locked) {
      return NextResponse.json(
        { error: "محاولات فاشلة كثيرة. حاولي بعد قليل" },
        { status: 429 }
      );
    }

    const isValid = await verifyCode(
      sanitizedUserId,
      sanitizedCode,
      validatedData.type
    );

    if (!isValid) {
      await recordFailedAttempt(`verify_${sanitizedUserId}_${ip}`);
      await recordFailedAttempt(`verify_user_${sanitizedUserId}`, 8, 900000);
      
      logSecurityEvent({
        action: "VERIFY_FAILED",
        userId: sanitizedUserId,
        ip,
        userAgent,
        status: "FAILURE",
        details: `Invalid ${validatedData.type} code`,
      });

      return NextResponse.json(
        { error: "الكود غير صحيح أو منتهي الصلاحية" },
        { status: 400 }
      );
    }

    await clearFailedAttempt(`verify_${sanitizedUserId}_${ip}`);
    await clearFailedAttempt(`verify_user_${sanitizedUserId}`);

    return NextResponse.json({
      success: true,
      message: "تم التحقق بنجاح",
    });
  } catch (error) {
    console.error("Verification error:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "حدث خطأ أثناء التحقق" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/auth/verify
 * Resend verification code
 */
export async function PUT(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || "unknown";

  try {
    const body = await request.json();
    const { userId, type = "EMAIL_VERIFICATION" } = body;
    // ZS-18: تحقق صارم من نوع الكود في إعادة الإرسال (قائمة مغلقة)
    const safeType = type === "PASSWORD_RESET" ? "PASSWORD_RESET" : "EMAIL_VERIFICATION";
    
    const sanitizedUserId = sanitizeInput(userId);
    if (!sanitizedUserId) {
      return NextResponse.json(
        { error: "معرف المستخدم مطلوب" },
        { status: 400 },
      );
    }

    // Check rate limit for resend
    const rateLimitResult = await checkRateLimit(`resend_${sanitizedUserId}_${ip}`);
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { 
          error: "يرجى الانتظار قبل طلب كود جديد",
          lockedUntil: rateLimitResult.lockedUntil,
        },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({
      where: { id: sanitizedUserId },
    });

    // SEC-STAGE5: رسالة موحّدة للجميع — لا نكشف وجود الحساب (لا 404) ولا نرسل إلا إذا وُجد.
    const unifiedMessage = "تم إرسال كود التحقق الجديد";

    if (!user) {
      // لا نكشف وجود الحساب عبر رسائل مختلفة.
      return NextResponse.json(
        { success: true, message: unifiedMessage },
        { status: 200 },
      );
    }

    // ZS-17: سقف إعادة إرسال لكل بريد (منع استنزاف حصة البريد) — رد موحّد فلا كشف
    const resendCap = await checkRateLimit(`resend_mail_${user.email}`, 5, 3600_000);
    if (!resendCap.allowed) {
      return NextResponse.json({ success: true, message: unifiedMessage });
    }

    // Create new verification code
    const code = await createVerificationCode(sanitizedUserId, safeType);

    logSecurityEvent({
      action: "VERIFY_CODE_RESENT",
      userId: sanitizedUserId,
      email: user.email,
      ip,
      userAgent,
      status: "SUCCESS",
      details: safeType,
    });

    // SEC-GUIDE 5: إرسال الكود فعلياً (SEC-038) — لا يكفي إنشاؤه في DB.
    const mail =
      safeType === "PASSWORD_RESET"
        ? await sendPasswordResetEmail(user.email, code, user.name)
        : await sendVerificationEmail(user.email, code, user.name);
    if (!mail.success) {
      console.error("[OTP] resend email failed:", mail.error);
      return NextResponse.json(
        { error: "تعذر إرسال البريد — حاول لاحقاً" },
        { status: 502 },
      );
    }

    // SEC-STAGE5: رسالة موحّدة للأنواع المختلفة — لا كشف حسابات.
    return NextResponse.json({
      success: true,
      message: unifiedMessage,
      // ملاحظة أمنية: لا نعيد الكود في الرد — يُرسل بالبريد فقط.
    });
  } catch (error) {
    console.error("Resend code error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إرسال الكود" },
      { status: 500 }
    );
  }
}
