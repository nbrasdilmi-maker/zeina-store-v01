import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import {
  checkRateLimit,
  logSecurityEvent,
  verifyPassword,
} from "@/lib/security";
import { sendPasswordResetTokenEmail } from "@/lib/email";
import { createAdminPasswordResetToken } from "@/lib/password-reset";

export const dynamic = "force-dynamic";

/**
 * AUD-1A-03 — إعادة تعيين كلمة مرور مستخدم من لوحة الإدارة.
 *
 * لم يعد المسار يكتب كلمة مرور جديدة ولا يعيدها ولا يعرضها:
 * - جلسة ADMIN صالحة + إعادة إثبات هوية بكلمة المرور الحالية (step-up).
 * - حد للمحاولات وسجل Audit (بلا كلمات مرور ولا رموز ولا بريد في السجل).
 * - يُنشأ رمز عشوائي أحادي الاستخدام محدود الصلاحية، ويُخزَّن كبصمة فقط،
 *   ويُرسل للمستخدم عبر البريد؛ الاستجابة عامة فلا تكشف وجود البريد.
 */
const resetSchema = z
  .object({
    email: z.string().email(),
    currentPassword: z.string().min(1).max(200),
  })
  .strict();

function requestMeta(request: NextRequest) {
  return {
    ip: getTrustedClientIp(request),
    userAgent: request.headers.get("user-agent") || undefined,
  };
}

const GENERIC_MESSAGE =
  "إذا كان البريد مسجلاً في النظام، أُرسل إليه رمز إعادة تعيين صالح لمرة واحدة.";

export async function POST(request: NextRequest) {
  const { ip, userAgent } = requestMeta(request);

  try {
    const rate = await checkRateLimit(`admin_manual_reset:${ip}`, 5, 300_000);
    if (!rate.allowed) {
      logSecurityEvent({
        action: "ADMIN_MANUAL_RESET_RATE_LIMITED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Rate limit exceeded",
      });
      return NextResponse.json(
        { success: false, error: "تم تجاوز عدد المحاولات المسموحة" },
        { status: 429 },
      );
    }

    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "غير مصرح لك بهذا الإجراء" },
        { status: 401 },
      );
    }

    if (authUser.role !== "ADMIN") {
      logSecurityEvent({
        action: "ADMIN_MANUAL_RESET_FORBIDDEN",
        userId: authUser.id,
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Non-admin session attempted a password reset",
      });
      return NextResponse.json(
        { success: false, error: "غير مصرح لك بهذا الإجراء" },
        { status: 403 },
      );
    }

    const parsed = resetSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "بيانات الطلب غير صالحة" },
        { status: 400 },
      );
    }

    const { email, currentPassword } = parsed.data;

    const admin = await db.user.findUnique({
      where: { id: authUser.id },
      select: { id: true, password: true },
    });
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "غير مصرح لك بهذا الإجراء" },
        { status: 401 },
      );
    }

    if (!(await verifyPassword(currentPassword, admin.password))) {
      logSecurityEvent({
        action: "ADMIN_MANUAL_RESET_INVALID_STEP_UP",
        userId: admin.id,
        ip,
        userAgent,
        status: "FAILURE",
        details: "Wrong current password",
      });
      return NextResponse.json(
        { success: false, error: "فشل تأكيد الهوية" },
        { status: 403 },
      );
    }

    const target = await db.user.findUnique({
      where: { email },
      select: { id: true, name: true },
    });

    if (target) {
      const token = await createAdminPasswordResetToken(target.id);
      const result = await sendPasswordResetTokenEmail(email, token, target.name);

      logSecurityEvent({
        action: result.success
          ? "ADMIN_MANUAL_RESET_LINK_SENT"
          : "ADMIN_MANUAL_RESET_EMAIL_FAILED",
        userId: admin.id,
        ip,
        userAgent,
        status: result.success ? "SUCCESS" : "FAILURE",
        details: "One-time password reset token issued",
      });
    } else {
      // استجابة مطابقة تماماً حتى لا يُكشف وجود البريد.
      logSecurityEvent({
        action: "ADMIN_MANUAL_RESET_UNKNOWN_ACCOUNT",
        userId: admin.id,
        ip,
        userAgent,
        status: "FAILURE",
        details: "No matching account",
      });
    }

    return NextResponse.json({ success: true, message: GENERIC_MESSAGE });
  } catch (error) {
    console.error("Admin manual reset error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ أثناء إعادة التعيين" },
      { status: 500 },
    );
  }
}
