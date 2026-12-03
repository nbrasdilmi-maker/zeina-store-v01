/**
 * Authentication Module
 * Uses the security module for password hashing and verification
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { createSession, verifySessionActivity } from "./session";
import {
  generateVerificationCode as secureGenerateCode,
  generateToken as secureGenerateToken,
  hashPassword,
  verifyPassword,
  verifyToken,
  generateSessionId,
  addUserSession,
  logSecurityEvent,
  sanitizeInput,
} from "./security";

// Re-export for backward compatibility
export const generateVerificationCode = secureGenerateCode;
export const generateToken = secureGenerateToken;
export { hashPassword, verifyPassword };

/** بصمة كود التحقق — يُخزَّن التجزئة لا النص الصريح. */
const OTP_HASH_PREFIX = "sha256:";

function hashOtp(code: string): string {
  return OTP_HASH_PREFIX + createHash("sha256").update(code).digest("hex");
}

/** مقارنة آمنة، مع تقبّل الأكواد القديمة المخزّنة صريحة حتى انتهاء صلاحيتها. */
function otpMatches(stored: string, presented: string): boolean {
  if (stored.startsWith(OTP_HASH_PREFIX)) {
    const a = Buffer.from(stored);
    const b = Buffer.from(hashOtp(presented));
    return a.length === b.length && timingSafeEqual(a, b);
  }
  return stored === presented;
}

// Create verification code for user
export async function createVerificationCode(
  userId: string,
  type: "EMAIL_VERIFICATION" | "PASSWORD_RESET"
): Promise<string> {
  const code = secureGenerateCode();
  // SEC-GUIDE 5: صلاحية قصيرة (5 دقائق) للحد من نافذة إعادة الاستخدام.
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  // Invalidate previous codes of same type
  await db.verificationCode.updateMany({
    where: {
      userId,
      type,
      used: false,
    },
    data: { used: true },
  });

  await db.verificationCode.create({
    data: {
      userId,
      code: hashOtp(code),
      type,
      expiresAt,
    },
  });

  return code;
}

// Verify the code
export async function verifyCode(
  userId: string,
  code: string,
  type: "EMAIL_VERIFICATION" | "PASSWORD_RESET"
): Promise<boolean> {
  // Sanitize inputs
  const sanitizedUserId = sanitizeInput(userId);
  const sanitizedCode = sanitizeInput(code);

  const verificationCode = await db.verificationCode.findFirst({
    where: {
      userId: sanitizedUserId,
      type,
      used: false,
      expiresAt: {
        gt: new Date(),
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!verificationCode || !otpMatches(verificationCode.code, sanitizedCode)) {
    logSecurityEvent({
      action: "VERIFICATION_FAILED",
      userId: sanitizedUserId,
      status: "FAILURE",
      details: `Invalid ${type} code`,
    });
    return false;
  }

  // SEC-GUIDE 5: حذف الكود فور الاستخدام الناجح (منع Replay) بدل تعليمه فقط.
  await db.verificationCode.delete({ where: { id: verificationCode.id } });

  // If email verification, mark user as verified
  if (type === "EMAIL_VERIFICATION") {
    await db.user.update({
      where: { id: sanitizedUserId },
      data: { isVerified: true },
    });

    logSecurityEvent({
      action: "EMAIL_VERIFIED",
      userId: sanitizedUserId,
      status: "SUCCESS",
    });
  }

  return true;
}

// Generate auth tokens for user — persisted session with refresh rotation support.
// ctx is optional so legacy callers (Google callback, etc.) keep working.
export async function generateAuthTokens(
  user: { id: string; email: string; role: string },
  ctx?: { ip?: string | null; userAgent?: string | null; deviceLabel?: string | null },
) {
  const issued = await createSession(user, ctx);
  return {
    accessToken: issued.accessToken,
    refreshToken: issued.refreshToken,
    sessionId: issued.sessionId,
  };
}

// Verify JWT token
export { verifyToken };

// Session management
export { generateSessionId, addUserSession };

// Security logging
export { logSecurityEvent };

// Identity verification function needed by the statistics file
function getRequestToken(req: Request): string | null {
    // SEC-GUIDE 1: الكوكي HttpOnly هو المصدر الأول. التوكن لا يُقرأ من
    // localStorage إطلاقاً، وBearer يُقبل فقط كتوافق مع عملاء API خارجيين.
    const cookieHeader = req.headers.get("cookie");
    if (cookieHeader) {
        for (const part of cookieHeader.split(";")) {
            const [name, ...valueParts] = part.trim().split("=");
            if (name === "access_token") {
                const value = valueParts.join("=");
                try { return decodeURIComponent(value); } catch { return value; }
            }
        }
    }

    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
        const bearer = authHeader.slice(7).trim();
        return bearer || null;
    }

    /* legacy token cookie retained below for older clients */
    if (!cookieHeader) {
        return null;
    }

    for (const part of cookieHeader.split(";")) {
        const [name, ...valueParts] = part.trim().split("=");
        if (name === "token") {
            const value = valueParts.join("=");
            try {
                return decodeURIComponent(value);
            } catch {
                return value;
            }
        }
    }

    return null;
}

export async function verifyAuth(req: Request) {
    const token = getRequestToken(req);

    if (!token) {
        return null;
    }

    try {
        const result = verifyToken(token);

        if (!result.valid || !result.payload) {
            return null;
        }

        const payload = result.payload as any;

        if (!payload.userId) {
            return null;
        }

        const user = await db.user.findUnique({
            where: { id: payload.userId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                isVerified: true,
                isActive: true,
            }
        });

        if (!user || !user.isVerified || !user.isActive) {
            return null;
        }

        // SEC-019/028/H3: فحص الجلسة وتحديث الخمول في استعلام واحد،
        // والكتابة تحدث مرة كل 60 ثانية بدل كل طلب. الإبطال يبقى فورياً.
        const sessionActivity = await verifySessionActivity(payload.sessionId);
        if (!sessionActivity.active) {
            return null;
        }

        return user;
    } catch (error) {
        return null;
    }
}