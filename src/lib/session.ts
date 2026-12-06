/**
 * زينة ستور — خدمة الجلسات والتوكنات (SEC-019/020/021/028/029)
 *
 * المبادئ:
 * - لا يُخزَّن أي refresh token بصيغته الخام؛ نخزّن SHA-256 فقط.
 * - كل جلسة لها familyId؛ إعادة استخدام refresh token قديمة تُبطل العائلة كلها.
 * - access token مرتبط بـ sessionId (jti) ويُرفض فور إبطال الجلسة.
 * - تتبّع الجهاز: user-agent + IP + تسمية مقروءة + آخر استخدام.
 */
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { db } from "./db";
import { generateAccessToken, logSecurityEvent, verifyToken } from "./security";
import {
  forgetAllSessions,
  forgetSession,
  peekActiveSession,
  rememberActiveSession,
} from "./session-cache";

const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** H3: لا نكتب «آخر نشاط» أكثر من مرة كل 60 ثانية للجلسة نفسها. */
const TOUCH_INTERVAL_MS = 60 * 1000;

/** SEC-029: سياسة صلاحية الجلسات حسب الدور (قرار صاحب المشروع 21/11/2026). */
interface RolePolicy {
  accessSeconds: number; // مدة access token بالثواني
  idleMs: number;        // انتهاء الخمول
  absoluteMs: number;    // السقف المطلق — لا يُمدَّد
}
const ROLE_POLICY: Record<string, RolePolicy> = {
  ADMIN:    { accessSeconds: 600,  idleMs: 30 * 60_000,     absoluteMs: 8 * 60 * 60_000 },
  AGENT:    { accessSeconds: 900,  idleMs: 30 * 60_000,     absoluteMs: 12 * 60 * 60_000 },
  MERCHANT: { accessSeconds: 900,  idleMs: 7 * MS_PER_DAY,  absoluteMs: 30 * MS_PER_DAY },
  CUSTOMER: { accessSeconds: 900,  idleMs: 30 * MS_PER_DAY, absoluteMs: 90 * MS_PER_DAY },
  // الكابتن بنفس زمن جلسة العميل صراحةً (لا يعتمد على القيمة الافتراضية).
  DELIVERY_AGENT: { accessSeconds: 900, idleMs: 30 * MS_PER_DAY, absoluteMs: 90 * MS_PER_DAY },
};
const DEFAULT_POLICY: RolePolicy = ROLE_POLICY.CUSTOMER;
function policyFor(role?: string | null): RolePolicy {
  return ROLE_POLICY[role || ""] || DEFAULT_POLICY;
}
/** مدة access token بالثواني لدور معيّن — تُستخدم لضبط maxAge الكوكي. */
export function getAccessTtlSeconds(role?: string | null): number {
  return policyFor(role).accessSeconds;
}
/** السقف المطلق بالثواني — يُستخدم لضبط maxAge كوكي refresh. */
export function getAbsoluteTtlSeconds(role?: string | null): number {
  return Math.floor(policyFor(role).absoluteMs / 1000);
}

export interface SessionContext {
  ip?: string | null;
  userAgent?: string | null;
  deviceLabel?: string | null;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  refreshExpiresAt: Date;
}

function getRefreshSecret(): string {
  if (!REFRESH_SECRET) {
    throw new Error("JWT_REFRESH_SECRET is required for refresh tokens");
  }
  return REFRESH_SECRET;
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** استخراج access token من Header أو كوكي token. */
export function extractAccessToken(req: Request): string | null {
  // SEC-GUIDE 1: الكوكي HttpOnly أولاً، ثم Bearer للتوافق مع عملاء API.
  const cookie = req.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "access_token" || name === "token") {
      const value = rest.join("=");
      try { return decodeURIComponent(value); } catch { return value; }
    }
  }
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;
  return null;
}

/** sessionId المرتبط بالـ access token الحالي (أو null). */
export function currentSessionId(req: Request): string | null {
  const token = extractAccessToken(req);
  if (!token) return null;
  const result = verifyToken(token);
  return result.valid && result.payload?.sessionId ? String(result.payload.sessionId) : null;
}

function describeDevice(userAgent?: string | null): string {
  if (!userAgent) return "جهاز غير معروف";
  const os = /Windows/i.test(userAgent)
    ? "Windows"
    : /Android/i.test(userAgent)
      ? "Android"
      : /iPhone|iPad|iOS/i.test(userAgent)
        ? "iOS"
        : /Mac OS X/i.test(userAgent)
          ? "macOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "نظام غير معروف";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "متصفح غير معروف";
  return `${browser} — ${os}`;
}

function signRefresh(
  userId: string,
  sessionId: string,
  familyId: string,
  refreshTtlSeconds: number,
): string {
  // jti فريد يضمن أن كل تدوير يُنتج توكنًا مختلفاً حتى لو وقع في نفس الثانية،
  // وإلا يمكن إعادة استخدام التوكن القديم دون كشفه (نفس الحمولة = نفس التوقيع).
  return jwt.sign(
    {
      userId,
      type: "refresh",
      sid: sessionId,
      familyId,
      jti: randomBytes(16).toString("hex"),
    },
    getRefreshSecret(),
    { expiresIn: refreshTtlSeconds, issuer: "tarifa-store" },
  );
}

/** إنشاء جلسة جديدة عند الدخول (أو عند إنشاء حساب). */
export async function createSession(
  user: { id: string; email: string; role: string },
  ctx: SessionContext = {},
): Promise<IssuedTokens> {
  const policy = policyFor(user.role);
  const now = Date.now();
  const sessionId = randomBytes(32).toString("hex");
  const familyId = randomBytes(16).toString("hex");
  const refreshTtlSeconds = Math.floor(policy.absoluteMs / 1000);
  const refreshToken = signRefresh(user.id, sessionId, familyId, refreshTtlSeconds);
  const accessToken = generateAccessToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    sessionId,
  }, `${policy.accessSeconds}s`);
  // refreshExpiresAt == السقف المطلق؛ التوكن لا يُمدَّد بعده حتى لو بقي نشطاً.
  const refreshExpiresAt = new Date(now + policy.absoluteMs);

  await db.session.create({
    data: {
      userId: user.id,
      refreshHash: hashRefreshToken(refreshToken),
      familyId,
      sessionId,
      userAgent: ctx.userAgent || null,
      ipAddress: ctx.ip || null,
      deviceLabel: ctx.deviceLabel || describeDevice(ctx.userAgent),
      expiresAt: refreshExpiresAt,
      idleExpiresAt: new Date(now + policy.idleMs),
    },
  });

  logSecurityEvent({
    action: "SESSION_CREATED",
    userId: user.id,
    ip: ctx.ip || undefined,
    userAgent: ctx.userAgent || undefined,
    status: "SUCCESS",
    details: sessionId,
  });

  return { accessToken, refreshToken, sessionId, refreshExpiresAt };
}

export type RotateResult =
  | ({ ok: true; accessExpiresIn: number } & IssuedTokens)
  | { ok: false; reason: "invalid" | "revoked" | "expired" | "idle_expired" | "reuse_detected" | "user_inactive" };

/**
 * تدوير refresh token. كل استخدام يُنتج توكن refresh جديداً ويُبطل القديم.
 * استخدام توكن سبق تدويره ⇒ إبطال عائلة الجلسات بالكامل (كشف سرقة).
 */
export async function rotateRefreshToken(
  token: string,
  ctx: SessionContext = {},
): Promise<RotateResult> {
  let payload: any;
  try {
    payload = jwt.verify(token, getRefreshSecret());
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (payload?.type !== "refresh" || !payload.sid || !payload.userId) {
    return { ok: false, reason: "invalid" };
  }

  const presentedHash = hashRefreshToken(token);
  const session = await db.session.findUnique({
    where: { refreshHash: presentedHash },
    include: { user: { select: { id: true, email: true, role: true, isActive: true } } },
  });

  // التوكن صالح التوقيع لكنه غير موجود ⇒ سبق تدويره أو سُحب ⇒ هجوم إعادة استخدام.
  if (!session) {
    await revokeFamily(payload.familyId, "REFRESH_REUSE_DETECTED");
    logSecurityEvent({
      action: "REFRESH_REUSE_DETECTED",
      userId: payload.userId,
      ip: ctx.ip || undefined,
      status: "FAILURE",
      details: payload.familyId,
    });
    return { ok: false, reason: "reuse_detected" };
  }

  if (session.revokedAt) return { ok: false, reason: "revoked" };
  if (session.expiresAt.getTime() <= Date.now()) return { ok: false, reason: "expired" };
  const idleDeadline = session.idleExpiresAt
    ? session.idleExpiresAt.getTime()
    : session.lastUsedAt.getTime() + policyFor(session.user?.role).idleMs;
  if (idleDeadline <= Date.now()) return { ok: false, reason: "idle_expired" };
  if (!session.user?.isActive) return { ok: false, reason: "user_inactive" };

  const policy = policyFor(session.user.role);
  const newRefresh = signRefresh(
    session.userId,
    session.sessionId,
    session.familyId,
    Math.floor(policy.absoluteMs / 1000),
  );
  await db.session.update({
    where: { id: session.id },
    data: {
      refreshHash: hashRefreshToken(newRefresh),
      lastUsedAt: new Date(),
      idleExpiresAt: new Date(Date.now() + policy.idleMs),
      userAgent: ctx.userAgent || session.userAgent,
      ipAddress: ctx.ip || session.ipAddress,
    },
  });

  const accessToken = generateAccessToken({
    userId: session.user.id,
    email: session.user.email,
    role: session.user.role,
    sessionId: session.sessionId,
  }, `${policy.accessSeconds}s`);

  logSecurityEvent({
    action: "REFRESH_ROTATED",
    userId: session.userId,
    ip: ctx.ip || undefined,
    status: "SUCCESS",
    details: session.sessionId,
  });

  return {
    ok: true,
    accessToken,
    refreshToken: newRefresh,
    sessionId: session.sessionId,
    refreshExpiresAt: session.expiresAt,
    accessExpiresIn: policy.accessSeconds,
  };
}

/**
 * H3 — فحص الجلسة وتحديث نشاطها في استعلام واحد.
 * نفس فحوص الأمان في `isSessionActive` + `touchSession`، لكن الكتابة تتم
 * فقط إن مضى 60 ثانية على آخر نشاط ⇒ 4 استعلامات ⇒ 2 لكل طلب مُصادَق.
 * لا كاش للجلسة: الإبطال يبقى فورياً كما كان.
 */
export async function verifySessionActivity(
  sessionId?: string | null,
): Promise<{ active: boolean }> {
  if (!sessionId) return { active: false };

  // H3: إجابة إيجابية حديثة تكفي؛ لا يوجد كاش للرفض أبداً (Fail-Closed).
  if (peekActiveSession(sessionId)) return { active: true };

  const session = await db.session.findUnique({
    where: { sessionId },
    include: { user: { select: { role: true } } },
  });
  if (!session || session.revokedAt) return { active: false };

  const now = Date.now();
  // السقف المطلق لا يُمدَّد أبداً.
  if (session.expiresAt.getTime() <= now) return { active: false };

  const policy = policyFor(session.user?.role);
  const idleDeadline = session.idleExpiresAt
    ? session.idleExpiresAt.getTime()
    : session.lastUsedAt.getTime() + policy.idleMs;
  if (idleDeadline <= now) return { active: false };

  // كتابة واحدة على الأقل كل 60 ثانية بدل كتابة في كل طلب.
  if (now - session.lastUsedAt.getTime() >= TOUCH_INTERVAL_MS) {
    await db.session.update({
      where: { id: session.id },
      data: {
        lastUsedAt: new Date(now),
        idleExpiresAt: new Date(now + policy.idleMs),
      },
    });
  }

  rememberActiveSession(sessionId);
  return { active: true };
}

/** هل الجلسة ما زالت صالحة؟ (يُستخدم في verifyAuth لكل المسارات المحمية) */
export async function isSessionActive(sessionId?: string | null): Promise<boolean> {
  if (!sessionId) return false;
  const session = await db.session.findUnique({
    where: { sessionId },
    include: { user: { select: { role: true } } },
  });
  if (!session || session.revokedAt) return false;

  const now = Date.now();
  // السقف المطلق: لا يُمدَّد أبداً.
  if (session.expiresAt.getTime() <= now) return false;

  const policy = policyFor(session.user?.role);
  // الجلسات القديمة (idleExpiresAt = NULL) تستخدم lastUsedAt كـ fallback آمن.
  const idleDeadline = session.idleExpiresAt
    ? session.idleExpiresAt.getTime()
    : session.lastUsedAt.getTime() + policy.idleMs;
  return idleDeadline > now;
}

/**
 * تحديث نقاط النشاط عند كل طلب مُصادَق — يُطيل الخمول فقط، لا السقف المطلق.
 * يُستدعى من verifyAuth في المرحلة 4.
 */
export async function touchSession(sessionId?: string | null): Promise<void> {
  if (!sessionId) return;
  const session = await db.session.findUnique({
    where: { sessionId },
    select: { id: true, user: { select: { role: true } } },
  });
  if (!session) return;
  const policy = policyFor(session.user?.role);
  await db.session.update({
    where: { id: session.id },
    data: { lastUsedAt: new Date(), idleExpiresAt: new Date(Date.now() + policy.idleMs) },
  });
}

/** SEC-029: هل أجرى المستخدم تحققاً إضافياً مؤخراً؟ */
export async function isStepUpFresh(
  sessionId?: string | null,
  maxAgeMs = 5 * 60_000,
): Promise<boolean> {
  if (!sessionId) return false;
  const session = await db.session.findUnique({
    where: { sessionId },
    select: { stepUpAt: true },
  });
  return !!session?.stepUpAt && session.stepUpAt.getTime() > Date.now() - maxAgeMs;
}

/** تسجيل نجاح التحقق الإضافي على الجلسة الحالية. */
export async function markStepUp(sessionId: string): Promise<void> {
  await db.session.update({ where: { sessionId }, data: { stepUpAt: new Date() } });
}

export async function revokeSession(
  identifier: string,
  reason = "USER_LOGOUT",
  userId?: string,
): Promise<boolean> {
  // Accept either the jti (sessionId) or the row id (from the devices list).
  const found = await db.session.findFirst({
    where: { OR: [{ sessionId: identifier }, { id: identifier }] },
    select: { id: true, userId: true, sessionId: true },
  });
  if (!found || (userId && found.userId !== userId)) return false;

  const result = await db.session.updateMany({
    where: { id: found.id, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  if (result.count > 0) {
    logSecurityEvent({ action: "SESSION_REVOKED", userId, status: "SUCCESS", details: `${found.sessionId}|${reason}` });
  }
  return result.count > 0;
}

export async function revokeAllUserSessions(
  userId: string,
  reason = "LOGOUT_ALL",
  exceptSessionId?: string,
): Promise<number> {
  const result = await db.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { sessionId: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  if (result.count > 0) {
    logSecurityEvent({ action: "SESSIONS_REVOKED_ALL", userId, status: "SUCCESS", details: `${result.count}|${reason}` });
  }
  return result.count;
}

async function revokeFamily(familyId: string, reason: string): Promise<void> {
  await db.session.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
}

export async function listUserSessions(userId: string) {
  const sessions = await db.session.findMany({
    where: { userId },
    orderBy: { lastUsedAt: "desc" },
    select: {
      id: true,
      sessionId: true,
      deviceLabel: true,
      userAgent: true,
      ipAddress: true,
      lastUsedAt: true,
      expiresAt: true,
      createdAt: true,
      revokedAt: true,
      revokedReason: true,
    },
  });
  return sessions.map((s) => ({
    ...s,
    active: !s.revokedAt && s.expiresAt.getTime() > Date.now(),
  }));
}

export async function renameDevice(userId: string, identifier: string, label: string): Promise<boolean> {
  const clean = label.trim().slice(0, 60);
  if (!clean) return false;
  const result = await db.session.updateMany({
    where: {
      userId,
      OR: [{ sessionId: identifier }, { id: identifier }],
    },
    data: { deviceLabel: clean },
  });
  return result.count > 0;
}
