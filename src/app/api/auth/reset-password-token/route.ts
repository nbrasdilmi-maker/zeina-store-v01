import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  logSecurityEvent,
  checkPasswordStrength,
} from "@/lib/security";
import {
  consumePasswordResetToken,
  setUserPasswordHash,
} from "@/lib/password-reset";

export const dynamic = "force-dynamic";

/**
 * AUD-1A-03 — استهلاك رمز إعادة التعيين المُرسل بالبريد.
 * الرمز عشوائي، أحادي الاستخدام، محدود الصلاحية، ومخزّن كبصمة فقط.
 * لا يُقبل userId ولا role من العميل؛ صاحب الحساب يُشتق من الرمز.
 */
const schema = z
  .object({
    // كود مقروء من 12 محرفاً، مع تقبّل رموز hex القديمة حتى انتهائها.
    token: z
      .string()
      .regex(/^(?:[A-HJ-NP-Z2-9]{12}|[a-f0-9]{64})$/, "صيغة الكود غير صالحة"),
    newPassword: z.string().min(12).max(128),
  })
  .strict();

export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || undefined;

  try {
    const rate = await checkRateLimit(`reset_token:${ip}`, 5, 900_000);
    if (!rate.allowed) {
      logSecurityEvent({
        action: "PASSWORD_RESET_TOKEN_RATE_LIMITED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Rate limit exceeded",
      });
      return NextResponse.json(
        { error: "محاولات كثيرة، حاولي لاحقاً" },
        { status: 429 },
      );
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });
    }

    // SEC-STAGE6: قوة كلمة المرور موحّدة (12+ مع تعقيد) على كل مسارات الإنشاء/إعادة التعيين.
    const strength = checkPasswordStrength(parsed.data.newPassword);
    if (!strength.isValid) {
      return NextResponse.json(
        { error: "كلمة المرور ضعيفة", details: strength.errors },
        { status: 400 },
      );
    }

    // الاستهلاك الذرّي يمنع إعادة استخدام الرمز أو تخمينه بالتوازي.
    const consumed = await consumePasswordResetToken(parsed.data.token);

    if (!consumed) {
      logSecurityEvent({
        action: "PASSWORD_RESET_TOKEN_INVALID",
        ip,
        userAgent,
        status: "FAILURE",
        details: "Invalid, expired or already used token",
      });
      return NextResponse.json(
        { error: "الرمز غير صالح أو منتهٍ أو مستخدم مسبقاً" },
        { status: 400 },
      );
    }

    await setUserPasswordHash(consumed.userId, parsed.data.newPassword);

    logSecurityEvent({
      action: "PASSWORD_RESET_TOKEN_USED",
      userId: consumed.userId,
      ip,
      userAgent,
      status: "SUCCESS",
      details: "One-time token consumed; password updated",
    });

    // لا تُعاد كلمة المرور ولا أي بيانات حسابية أخرى.
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Password reset token error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إعادة التعيين" },
      { status: 500 },
    );
  }
}
