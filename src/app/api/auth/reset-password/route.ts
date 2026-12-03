import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { verifyCode, hashPassword } from "@/lib/auth";
import { checkRateLimit, logSecurityEvent, checkPasswordStrength } from "@/lib/security";
import { revokeAllUserSessions } from "@/lib/session";
import { z } from "zod";

/**
 * إعادة تعيين كلمة المرور بنفسي — بعد SEC-037 / إزالة كشف الحساب.
 *
 * - لم يعد العميل يرسل `userId`: الهوية تُشتق خادمياً من البريد.
 *   أي `userId` في الجسم يُتجاهل (Zod strip) ولا يُستخدم أبداً.
 * - رسالة الفشل موحّدة لبريد غير مسجل أو كود خاطئ ⇒ لا كشف لوجود الحساب.
 * - حدّان للمحاولات: لكل IP ولكل بريد (بصمة SHA-256) ⇒ يحدّ من تخمين الكود.
 * - التحقق من الكود واستهلاكه يتم عبر `verifyCode` (استهلاك لمرة واحدة).
 */

const resetPasswordSchema = z.object({
  email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  code: z.string().length(6, "الكود يجب أن يكون 6 أرقام"),
  newPassword: z
    .string()
    .min(12, "كلمة المرور يجب أن تكون 12 أحرف على الأقل")
    .max(128),
});

const INVALID_CODE_MESSAGE = "الكود غير صحيح أو منتهي الصلاحية";
const RATE_LIMITED_MESSAGE = "محاولات كثيرة، حاولي لاحقاً";

function getClientIp(request: NextRequest): string {
  return getTrustedClientIp(request);
}

function emailFingerprint(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") || undefined;

  try {
    const rate = await checkRateLimit(`reset_ip:${ip}`, 6, 15 * 60_000);
    if (!rate.allowed) {
      logSecurityEvent({
        action: "RESET_PASSWORD_RATE_LIMITED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Reset-password rate limit exceeded",
      });
      return NextResponse.json(
        { error: RATE_LIMITED_MESSAGE },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "بيانات غير صالحة" },
        { status: 400 },
      );
    }

    const { email, code, newPassword } = parsed.data;

    // SEC-STAGE6: قوة كلمة المرور موحّدة (12+ مع تعقيد) على كل مسارات الإنشاء/إعادة التعيين.
    const strength = checkPasswordStrength(newPassword);
    if (!strength.isValid) {
      return NextResponse.json(
        { error: "كلمة المرور ضعيفة", details: strength.errors },
        { status: 400 },
      );
    }

    const emailRate = await checkRateLimit(
      `reset_email:${emailFingerprint(email)}`,
      6,
      15 * 60_000,
    );
    if (!emailRate.allowed) {
      logSecurityEvent({
        action: "RESET_PASSWORD_EMAIL_RATE_LIMITED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Reset-password per-account rate limit exceeded",
      });
      return NextResponse.json(
        { error: RATE_LIMITED_MESSAGE },
        { status: 429 },
      );
    }

    const user = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });

    // رسالة واحدة للحالتين: بريد غير مسجل أو كود غير صالح.
    if (!user) {
      // عمل مكافئ (استعلام فاشل) لتقليل فرق التوقيت بين «بريد غير مسجل» و«كود خاطئ».
      await verifyCode("__unknown_user__", code, "PASSWORD_RESET");
      return NextResponse.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    const isValid = await verifyCode(user.id, code, "PASSWORD_RESET");
    if (!isValid) {
      logSecurityEvent({
        action: "RESET_PASSWORD_INVALID_CODE",
        userId: user.id,
        ip,
        userAgent,
        status: "FAILURE",
        details: "Invalid or expired reset code",
      });
      return NextResponse.json({ error: INVALID_CODE_MESSAGE }, { status: 400 });
    }

    const hashedPassword = await hashPassword(newPassword);
    await db.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    // SEC-028: كل الجلسات القديمة تصبح باطلة بعد تغيير كلمة المرور.
    await revokeAllUserSessions(user.id, "PASSWORD_CHANGED");

    logSecurityEvent({
      action: "RESET_PASSWORD_COMPLETED",
      userId: user.id,
      ip,
      userAgent,
      status: "SUCCESS",
      details: "Password reset via emailed code",
    });

    return NextResponse.json({
      success: true,
      message: "تم إعادة تعيين كلمة المرور بنجاح",
    });
  } catch {
    console.error("Reset password error");
    return NextResponse.json(
      { error: "حدث خطأ أثناء إعادة تعيين كلمة المرور" },
      { status: 500 },
    );
  }
}
