import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/security";

/**
 * AUD-1A-03 — رموز إعادة تعيين كلمة المرور الإدارية.
 *
 * - الرمز 32 بايت عشوائي (64 محرف hex) لا يُخزَّن أبداً كنص مكشوف.
 * - يُخزَّن في `VerificationCode.code` كبصمة `sha256:<hash>` فقط.
 * - صلاحية 30 دقيقة، واستخدام واحد فقط (استهلاك ذرّي عبر updateMany).
 * - لا يعتمد على أي معرّف قادم من العميل؛ صاحب الرمز يُشتق من السجل.
 */
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

function fingerprint(rawToken: string): string {
  return `sha256:${createHash("sha256").update(rawToken).digest("hex")}`;
}

/** يُستخدم لمقارنة البصمات دون اعتماد على مقارنة نصوص عادية. */
export function safeHashEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export async function createAdminPasswordResetToken(
  userId: string,
): Promise<string> {
  const rawToken = randomBytes(32).toString("hex");

  // أي رمز سابق غير مستخدم لهذا المستخدم يُبطل قبل إصدار رمز جديد.
  await db.verificationCode.updateMany({
    where: { userId, type: "PASSWORD_RESET", used: false },
    data: { used: true },
  });

  await db.verificationCode.create({
    data: {
      userId,
      code: fingerprint(rawToken),
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    },
  });

  return rawToken;
}

/**
 * يستهلك الرمز ذرّياً ويعيد معرّف صاحبه، أو null إذا كان غير صالح/منتهياً/مستخدماً.
 * لا تُسجَّل قيمة الرمز هنا.
 */
export async function consumePasswordResetToken(
  rawToken: string,
): Promise<{ userId: string } | null> {
  const storedHash = fingerprint(rawToken);
  const record = await db.verificationCode.findFirst({
    where: {
      code: storedHash,
      type: "PASSWORD_RESET",
      used: false,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, userId: true, code: true },
  });

  if (!record || !safeHashEquals(record.code, storedHash)) {
    return null;
  }

  const claimed = await db.verificationCode.updateMany({
    where: {
      id: record.id,
      used: false,
      expiresAt: { gt: new Date() },
    },
    data: { used: true },
  });

  if (claimed.count === 0) {
    return null;
  }

  // إبطال أي رموز أخرى متبقية للمستخدم بعد استخدام أحدها.
  await db.verificationCode.updateMany({
    where: {
      userId: record.userId,
      type: "PASSWORD_RESET",
      used: false,
      id: { not: record.id },
    },
    data: { used: true },
  });

  return { userId: record.userId };
}

/** كلمة المرور تُكتب دائماً كبصمة bcrypt، ولا تُعاد أو تُسجَّل. */
export async function setUserPasswordHash(
  userId: string,
  newPassword: string,
): Promise<void> {
  const hashedPassword = await hashPassword(newPassword);
  await db.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
  });
}
