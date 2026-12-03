/**
 * 🔒 Security Utilities for Tarifa Store
 * ✅ SECURED VERSION v2.0 - All Critical Vulnerabilities Fixed
 */
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs"; // ✅ FIXED: Using bcrypt now!
import crypto from "crypto";
import {
  checkRateLimit as redisCheckRateLimit,
  clearFailedAttempt as redisClearFailedAttempt,
  clearRateLimit as redisClearRateLimit,
  recordFailedAttempt as redisRecordFailedAttempt,
  getFailedAttemptState as redisGetFailedAttemptState,
} from "@/lib/rate-limit";

// ==================== JWT CONFIGURATION ====================
const getJWTSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === "tarifa-secret-key-change-in-production") {
    console.error("🚨 SECURITY ALERT: JWT_SECRET not set!");
    if (process.env.NODE_ENV === "production")
      throw new Error("JWT_SECRET required");
  }
  return secret || crypto.randomBytes(64).toString("hex");
};

// Session Store (يبقى محلياً — الجلسات مُشفّرة داخل التوكن)
const userSessions = new Map<string, any>();

// ==================== INPUT SANITIZATION ====================
export function sanitizeString(input: string): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .trim();
}
export const sanitizeInput = sanitizeString;

export function sanitizeHTML(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/on\w+\s*=/gi, "data-blocked=")
    .replace(/javascript:/gi, "blocked:")
    .replace(/vbscript:/gi, "blocked:");
}

export function isValidEmail(email: string): boolean {
  return /^[^@]+@[^@]+\.[^@]+$/.test(email);
}

// ==================== PASSWORD POLICY ====================
// حد أدنى متفق عليه عبر كل مسارات إنشاء/إعادة تعيين كلمة المرور (SEC-STAGE6).
export const MIN_PASSWORD_LENGTH = 12;

export function validatePassword(password: string): {
  isValid: boolean;
  errors: string[];
} {
  const e: string[] = [];
  if (password.length < MIN_PASSWORD_LENGTH) e.push(`${MIN_PASSWORD_LENGTH}+ أحرف مطلوبة`);
  if (!/[A-Z]/.test(password)) e.push("حرف كبير مطلوب");
  if (!/[a-z]/.test(password)) e.push("حرف صغير مطلوب");
  if (!/[0-9]/.test(password)) e.push("رقم مطلوب");
  return { isValid: e.length === 0, errors: e };
}
export const checkPasswordStrength = validatePassword;

export function sanitizeObject<T>(obj: T): T {
  const o: any = {};
  for (const [k, v] of Object.entries(obj as any)) {
    if (typeof v === "string") o[k] = sanitizeInput(v);
    else if (typeof v === "object" && v !== null && !Array.isArray(v))
      o[k] = sanitizeObject(v as any);
    else if (Array.isArray(v))
      o[k] = v.map((i) => (typeof i === "string" ? sanitizeInput(i) : i));
    else o[k] = v;
  }
  return o as T;
}

// ==================== RATE LIMITING (Redis داخلي) ====================
// ملاحظة: became async لأن التخزين صار في Redis (مشترك بين كل نسخ PM2).
export async function checkRateLimit(
  key: string,
  max = 5,
  windowMs = 60000,
): Promise<{
  allowed: boolean;
  remaining: number;
  resetTime: number;
  lockedUntil?: number;
  message?: string;
}> {
  const result = await redisCheckRateLimit(
    key,
    max,
    Math.max(1, Math.ceil(windowMs / 1000)),
  );
  const resetTime = Date.now() + result.retryAfterSeconds * 1000;
  return {
    allowed: result.allowed,
    remaining: result.remaining,
    resetTime,
    lockedUntil: result.allowed ? undefined : resetTime,
    message: result.allowed ? undefined : "تجاوزت الحد المسموح",
  };
}

export async function recordFailedAttempt(
  id: string,
  max = 5,
  lockoutMs = 900000,
): Promise<{ locked: boolean; remaining: number; lockoutUntil?: number }> {
  const result = await redisRecordFailedAttempt(
    id,
    max,
    Math.max(1, Math.ceil(lockoutMs / 1000)),
  );
  return {
    locked: result.locked,
    remaining: Math.max(0, max - result.count),
    lockoutUntil: result.locked
      ? Date.now() + result.retryAfterSeconds * 1000
      : undefined,
  };
}
/** هل الحساب/العنوان مغلق بسبب محاولات فاشلة سابقة؟ (قراءة فقط) */
export async function getFailedAttemptState(
  id: string,
  max = 5,
): Promise<{ count: number; locked: boolean; retryAfterSeconds: number }> {
  return redisGetFailedAttemptState(id, max);
}

export async function clearFailedAttempt(id: string): Promise<void> {
  await redisClearFailedAttempt(id);
}
export async function clearRateLimit(key: string): Promise<void> {
  await redisClearRateLimit(key);
}

// ==================== PASSWORD HASHING (bcrypt) ✅ FIXED ====================
export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(
    password,
    parseInt(process.env.BCRYPT_SALT_ROUNDS || "12"),
  );
}
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

// ==================== JWT TOKENS ====================
const TOKEN_ISSUER = "tarifa-store";

export function generateAccessToken(payload: any, expiresIn?: string): string {
  return jwt.sign(payload, getJWTSecret(), {
    expiresIn: (expiresIn || process.env.JWT_ACCESS_EXPIRES_IN || "15m") as any,
    issuer: TOKEN_ISSUER,
  });
}
export function verifyToken(token: string): { valid: boolean; payload?: any } {
  try {
    return { valid: true, payload: jwt.verify(token, getJWTSecret(), { issuer: TOKEN_ISSUER }) };
  } catch {
    return { valid: false };
  }
}

// ==================== AUTHENTICATION WRAPPER ====================
/**
 * ✅ دالة وسيطة للتحقق من الهوية من خلال طلبات الـ API
 * تستخرج التوكن وتتأكد من صلاحيته لفتح الأبواب للمديرين والتجار
 */
export async function verifyAuth(req: Request) {
  try {
    // 1. استخراج التوكن من رأس الطلب (Authorization Header)
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }

    const token = authHeader.split(" ")[1];

    // 2. استخدام دالة التحقق الموجودة في ملفك
    const { valid, payload } = verifyToken(token);

    if (!valid || !payload) {
      return null;
    }

    // 3. إعادة بيانات المستخدم (المعرف، البريد، الرتبة)
    return payload;
  } catch (error) {
    logSecurityEvent({
      action: "VERIFY_AUTH_ERROR",
      status: "FAILURE",
      details: String(error),
    });
    return null;
  }
}

// ==================== SESSION MANAGEMENT ====================
export function generateSessionId(): string {
  return crypto.randomBytes(32).toString("hex");
}
export function addUserSession(userId: string, sid: string): void {
  userSessions.set(sid, { sid, createdAt: Date.now() });
}
// ==================== MESSAGES ====================
export const ACCOUNT_DISABLED_MESSAGE = "تم تعطيل حسابك. يرجى التواصل مع الإدارة";

// ==================== DATA ENCRYPTION (AES-256-GCM) ====================
const getEncryptionKey = (): Buffer => {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    throw new Error("ENCRYPTION_KEY environment variable is required");
  }

  // ندعم أي صيغة للمفتاح (base64 صحيح 32 بايت / hex / نص عادي):
  // إن كان base64 بطول 32 بايت نستخدمه كما هو، وإلا نشتق sha256 ثابت بطول 32 بايت.
  const fromBase64 = Buffer.from(key, "base64");
  if (fromBase64.length === 32) return fromBase64;

  return crypto.createHash("sha256").update(key).digest();
};

export function encryptData(text: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(text, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const result = {
    iv: iv.toString("base64"),
    encrypted: encrypted.toString("base64"),
    authTag: authTag.toString("base64"),
  };
  return JSON.stringify(result);
}

export function decryptData(encryptedData: string): string {
  try {
    const key = getEncryptionKey();
    const { iv, encrypted, authTag } = JSON.parse(encryptedData);
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(authTag, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encrypted, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (error) {
    console.error("Decryption failed:", error);
    return encryptedData;
  }
}

// ==================== DETECTION UTILITIES ====================
export function hasSQLInjection(input: string): boolean {
  return [
    /\bSELECT\b.*\bFROM\b/i,
    /\bDROP\b/i,
    /(--)/,
    /\bUNION\b.*\bSELECT\b/i,
  ].some((p) => p.test(input));
}
export function hasXSS(input: string): boolean {
  return [/<script/i, /javascript:/i, /on\w+=/i].some((p) => p.test(input));
}
export function generateSecureToken(l = 32): string {
  const c = "ABCDEFabcdef0123456789";
  const v = new Uint32Array(l);
  crypto.getRandomValues(v);
  return Array.from(v, (x) => c[x % c.length]).join("");
}
export const generateToken = generateSecureToken;
export function generateVerificationCode(): string {
  // مولّد تشفيري بدل Math.random() — لا يمكن التنبؤ بالأرقام التالية.
  return String(crypto.randomInt(100000, 1000000));
}
interface LogE {
  action: string;
  status: string;
  details?: string;
  ip?: string;
  userId?: string;
  email?: string;
  userAgent?: string;
}
export function logSecurityEvent(e: LogE): void {
  console.warn(
    "[SECURITY]",
    JSON.stringify({ ...e, ts: new Date().toISOString() }),
  );
}
