import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import {
  hashPassword,
  verifyPassword,
  checkRateLimit,
  logSecurityEvent,
  checkPasswordStrength,
} from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/reset-password — SEC-003
 *
 * Self-service password change for the signed-in administrator only.
 *
 * Hardening applied in Phase 1A:
 * - No secret key in the code or in the environment (the old backdoor key was removed).
 * - A valid ADMIN session is mandatory (401 without identity, 403 for another role).
 * - Step-up: the current password must be supplied and verified before the change.
 * - The new password is chosen by the caller and validated (12..128 chars);
 *   it is never generated server-side and never returned in any response/log.
 * - Rate limited per IP.
 *
 * Deferred to Phase 2 (SEC-023 / SEC-028):
 * - Mandatory TOTP one-time code as a second step-up factor.
 * - Invalidating every existing session of the account after the change.
 * - Sending an out-of-band email notification.
 */
export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const userAgent = request.headers.get("user-agent") || "unknown";

  try {
    const rateLimit = await checkRateLimit(`admin_reset_${ip}`, 3, 300000);
    if (!rateLimit.allowed) {
      logSecurityEvent({
        action: "ADMIN_RESET_BLOCKED",
        ip,
        userAgent,
        status: "BLOCKED",
        details: "Rate limit exceeded",
      });

      return NextResponse.json(
        { error: "تم تجاوز عدد المحاولات المسموحة" },
        { status: 429 },
      );
    }

    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    if (authUser.role !== "ADMIN") {
      logSecurityEvent({
        action: "ADMIN_RESET_FORBIDDEN",
        userId: authUser.id,
        ip,
        userAgent,
        status: "BLOCKED",
        details: `Role ${authUser.role} attempted an admin password change`,
      });

      return NextResponse.json(
        { error: "غير مصرح لك بتغيير كلمة مرور الإدارة" },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    // Step-up factor #1. The TOTP factor is implemented in Phase 2 (SEC-023).
    if (!currentPassword) {
      return NextResponse.json(
        { error: "يجب تأكيد الهوية بكلمة المرور الحالية" },
        { status: 403 },
      );
    }

    const admin = await db.user.findUnique({
      where: { id: authUser.id },
      select: { id: true, email: true, password: true },
    });

    if (!admin) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const passwordOk = await verifyPassword(currentPassword, admin.password);
    if (!passwordOk) {
      logSecurityEvent({
        action: "ADMIN_RESET_INVALID_PASSWORD",
        userId: admin.id,
        ip,
        userAgent,
        status: "FAILURE",
        details: "Wrong current password",
      });

      return NextResponse.json(
        { error: "كلمة المرور الحالية غير صحيحة" },
        { status: 401 },
      );
    }

    if (newPassword.length > 128) {
      return NextResponse.json(
        { error: "كلمة المرور الجديدة يجب أن تكون بين 12 و128 محرفاً" },
        { status: 400 },
      );
    }

    const strength = checkPasswordStrength(newPassword);
    if (!strength.isValid) {
      return NextResponse.json(
        { error: "كلمة المرور ضعيفة", details: strength.errors },
        { status: 400 },
      );
    }

    if (newPassword === currentPassword) {
      return NextResponse.json(
        { error: "يجب اختيار كلمة مرور مختلفة عن الحالية" },
        { status: 400 },
      );
    }

    const hashedPassword = await hashPassword(newPassword);

    await db.user.update({
      where: { id: admin.id },
      data: { password: hashedPassword },
    });

    logSecurityEvent({
      action: "ADMIN_PASSWORD_RESET",
      userId: admin.id,
      ip,
      userAgent,
      status: "SUCCESS",
      details: "Self-service admin password change",
    });

    // Deliberately no password, hash, or credential payload in the response.
    return NextResponse.json({
      success: true,
      message: "تم تغيير كلمة المرور",
    });
  } catch (error) {
    console.error("Admin reset error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إعادة التعيين" },
      { status: 500 },
    );
  }
}
