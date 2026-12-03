import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { createPasswordResetToken } from "@/lib/password-reset";
import { sendPasswordResetTokenEmail } from "@/lib/email";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { z } from "zod";

/**
 * SEC-037 / P2 (كشف الحساب) — إعادة تعيين كلمة المرور بنفسي.
 *
 * - الاستجابة **متطابقة** نصاً وحالةً سواء كان البريد مسجلاً أم لا (لا `userId`).
 * - حدّان للمحاولات: لكل IP ولكل بريد (بصمة SHA-256 للبريد، بلا تخزينه في المفتاح).
 * - تسريب التوقيت: لا ننتظر إرسال البريد (قد يستغرق ثواني)، ونُسوّي زمن الاستجابة
 *   إلى حدٍّ أدنى ثابت مع اهتزاز عشوائي صغير لكلا الفرعين.
 *
 * ملاحظات مقصودة خارج هذه الجولة:
 * - `createVerificationCode` ما زال يخزّن كوداً صريحاً ويستخدم مولّداً غير تشفيري
 *   (SEC-036)، ويُعالج في مرحلة مستقلة.
 * - يُستخرج IP من `@/lib/client-ip` الموثوق (X-Real-IP من nginx ثم آخر عنصر في XFF)،
 *   لا من العنصر الأول القابل للتزوير (AUD-1A-05).
 */

const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email("البريد الإلكتروني غير صحيح"),
  })
  .strict();

const GENERIC_MESSAGE =
  "إذا كان البريد مسجل، ستصلك رسالة لإعادة تعيين كلمة المرور";
const RATE_LIMITED_MESSAGE = "محاولات كثيرة، حاولي لاحقاً";

// حد أدنى لزمن الاستجابة + اهتزاز، لجعل فرعي «موجود/غير موجود» غير قابلين للتمييز.
const MIN_RESPONSE_MS = 250;
const RESPONSE_JITTER_MS = 120;

function getClientIp(request: NextRequest): string {
  return getTrustedClientIp(request);
}

function emailFingerprint(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

async function equalizeTiming(startedAt: number): Promise<void> {
  const target =
    MIN_RESPONSE_MS + Math.floor(Math.random() * RESPONSE_JITTER_MS);
  const elapsed = Date.now() - startedAt;
  if (elapsed < target) {
    await new Promise((resolve) => setTimeout(resolve, target - elapsed));
  }
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") || undefined;

  try {
    const body = await request.json().catch(() => null);
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "البريد الإلكتروني غير صحيح" },
        { status: 400 },
      );
    }

    const email = parsed.data.email;

    const ipLimit = await checkRateLimit(`forgot_ip:${ip}`, 6, 15 * 60_000);
    const emailLimit = await checkRateLimit(
      `forgot_email:${emailFingerprint(email)}`,
      3,
      15 * 60_000,
    );
    if (!ipLimit.allowed || !emailLimit.allowed) {
      logSecurityEvent({
        action: "FORGOT_PASSWORD_RATE_LIMITED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Forgot-password rate limit exceeded",
      });
      return NextResponse.json(
        { success: false, error: RATE_LIMITED_MESSAGE },
        { status: 429 },
      );
    }

    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });

    if (user) {
      // رمز قوي لمرة واحدة (64 محرفاً عشوائياً، بصمة sha256، صلاحية 30 دقيقة)
      // بدل كود سداسي أضعف — يمنع التخمين ويمنع تخفيض قوة كلمة المرور.
      const token = await createPasswordResetToken(user.id);

      // لا ننتظر SMTP: مدة الإرسال تكشف وجود الحساب. الفشل يُسجّل بلا بريد ولا رمز.
      void sendPasswordResetTokenEmail(user.email, token, user.name)
        .then((result) => {
          if (!result.success) {
            console.error("Failed to send password reset email");
          }
        })
        .catch(() => console.error("Failed to send password reset email"));
    }

    await equalizeTiming(startedAt);

    // نفس الجسم والحالة للبريد المسجل وغير المسجل — لا `userId` ولا أي تفصيل.
    return NextResponse.json({
      success: true,
      message: GENERIC_MESSAGE,
    });
  } catch (error) {
    console.error("Forgot password error");
    await equalizeTiming(startedAt);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
