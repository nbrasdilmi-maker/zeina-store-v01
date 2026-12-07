/**
 * زينة ستور — جلسة العميل (Client Session)
 * بديل نظيف لطبقة "وضع التجربة": لا جلسات تجريبية ولا عزل بيانات.
 */
import { unlinkDevicePushSubscription } from "@/lib/push-client";
import { clearCheckoutProfile } from "@/lib/checkout-draft";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isVerified: boolean;
  isGuest?: boolean;
  address?: string;
}

const CART_STORAGE_KEY = "tarifa_cart";
const WISHLIST_STORAGE_KEY = "tarifa_wishlist";

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/** M3: إشارة واحدة تُخبر كل المستمعين أن الهوية تغيّرت في هذا التبويب. */
export const AUTH_CHANGED_EVENT = "zeina:auth-changed";

export function emitAuthChanged(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
}

function normalizeUser(raw: any): AuthUser {
  return {
    id: String(raw?.id || ""),
    name: String(raw?.name || "مستخدم"),
    email: String(raw?.email || ""),
    phone: String(raw?.phone || ""),
    role: String(raw?.role || "CUSTOMER"),
    isVerified: raw?.isVerified !== false,
    isGuest: Boolean(raw?.isGuest),
    address: raw?.address ? String(raw.address) : undefined,
  };
}

/** المستخدم الحالي (من localStorage) أو null */
export function readAnyUser(): AuthUser | null {
  if (!isBrowser()) return null;

  const rawUser = localStorage.getItem("user");
  if (!rawUser) return null;

  try {
    const user = normalizeUser(JSON.parse(rawUser));
    return user.id ? user : null;
  } catch {
    return null;
  }
}

/**
 * SEC-GUIDE 1: لا يوجد توكن في localStorage أو sessionStorage.
 * التوكنات تعيش في كوكيز HttpOnly يديرها الخادم؛ هذه الدالة تُبقي فقط
 * توقيعاً توافقياً للكود القديم وتُعيد قيمة فارغة دائماً.
 */
export function getAuthToken(): string {
  return "";
}

/** تسجيل الخروج (محلي + فك ربط إشعارات هذا الجهاز عن الحساب) */
export function clearAuthSession() {
  if (!isBrowser()) return;
  // SEC-GUIDE 1: لا يوجد توكن محلي لإرساله؛ فك ربط Push يتم عبر مسار الخادم.
  try {
    const rawUser = localStorage.getItem("user");
    const userId = rawUser
      ? (JSON.parse(rawUser)?.id as string | undefined)
      : undefined;
    if (userId) clearCheckoutProfile(userId);
  } catch {
    /* تجاهل — الأصل أن الخروج يتم حتى لو فشل التنظيف */
  }
  localStorage.removeItem("user");
  emitAuthChanged();
}

/**
 * فك ربط اشتراك Push عن الحساب الحالي مع الانتظار الفعلي.
 * يُستخدم قبل تبديل الهوية (دخول حساب آخر على نفس الجهاز) حتى لا يصل
 * طلب ربط الحساب الجديد قبل انتهاء فك ربط الحساب السابق.
 */
export async function detachPushFromCurrentSession(): Promise<void> {
  if (!isBrowser()) return;
  const token = getAuthToken();
  if (!token) return;
  await unlinkDevicePushSubscription(token);
}

/** مسح اختيارات السلة/المفضلة (تُستخدم عند تغيّر الهوية) */
export function clearGuestSelection() {
  if (!isBrowser()) return;
  localStorage.removeItem(CART_STORAGE_KEY);
  localStorage.removeItem(WISHLIST_STORAGE_KEY);
}

/**
 * الشراء كضيف مُلغى نهائياً — كل الطلبات تتطلب حساباً مسجّلاً.
 */
export function isGuestCheckoutEnabled(): boolean {
  return false;
}

/**
 * تجهيز هوية الشراء — تتطلب حساباً مسجّلاً أو تسجيل دخول.
 * 1) مستخدم مسجّل دخولاً → يُستخدم مباشرة.
 * 2) غير مسجّل → يُرفض الطلب مع رسالة واضحة.
 */
export async function ensureCheckoutIdentity(input: {
  name?: string;
  phone?: string;
}): Promise<{ user: AuthUser; token: string }> {
  if (!isBrowser()) {
    throw new Error("تعذر تجهيز جلسة الشراء");
  }

  const rawUser = localStorage.getItem("user");
  if (rawUser) {
    try {
      const user = normalizeUser(JSON.parse(rawUser));
      // المصادقة عبر كوكي HttpOnly — لا توكن محلي مطلوب.
      if (user.id) return { user, token: "" };
    } catch {
      // نتابع لطلب تسجيل الدخول
    }
  }

  // لا يوجد شراء كزائر — يُرفض الطلب برسالة واضحة.
  throw new Error("لإتمام الطلب، يرجى إنشاء حساب أو تسجيل الدخول بحسابك");
}

// ==================== جلسات موثّقة (SEC-019/020/021) ====================

interface RefreshedSession {
  token: string;
  sessionId?: string;
  refreshExpiresAt?: string;
  accessExpiresIn?: number;
}

// SEC-029: مؤقّت التجديد الاستباقي — يُلغى عند الخروج.
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleAccessTokenRefresh(ttlSeconds: number): void {
  if (!isBrowser()) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  const delayMs = Math.max(30_000, Math.floor(ttlSeconds * 800)); // 80% من المدة، بحد أدنى 30 ثانية
  refreshTimer = setTimeout(() => { void refreshAccessToken(); }, delayMs);
}
function cancelAccessTokenRefresh(): void {
  if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
}

// SEC-029: طلب تجديد واحد فقط في اللحظة — يمنع إعادة استخدام التوكن القديم
// (اللي كانت تسبب REFRESH_REUSE_DETECTED وتسجيل خروج تلقائي).
let refreshInFlight: Promise<RefreshedSession | null> | null = null;

async function doRefreshAccessToken(): Promise<RefreshedSession | null> {
  if (!isBrowser()) return null;
  try {
    const response = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data?.token) return null;
    if (typeof data.accessExpiresIn === "number") {
      scheduleAccessTokenRefresh(data.accessExpiresIn);
    }
    return {
      token: "",
      sessionId: data.sessionId,
      refreshExpiresAt: data.refreshExpiresAt,
      accessExpiresIn: data.accessExpiresIn,
    };
  } catch {
    return null;
  }
}

/** تجديد آمن: كل المستدعين في نفس اللحظة يشاركون نفس الطلب. */
export async function refreshAccessToken(): Promise<RefreshedSession | null> {
  if (!refreshInFlight) {
    refreshInFlight = doRefreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/** طلب إلغاء الجلسة الحالية على الخادم ثم تنظيف العميل. */
export async function endSession(): Promise<void> {
  if (!isBrowser()) return;
  cancelAccessTokenRefresh();
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
  } catch {
    // تنظيف العميل يجب أن ينجح حتى لو تعذّر الاتصال.
  }
  clearAuthSession();
}

/** إلغاء كل أجهزة المستخدم. */
export async function endAllSessions(): Promise<number> {
  if (!isBrowser()) return 0;
  cancelAccessTokenRefresh();
  try {
    const response = await fetch("/api/auth/logout-all", { method: "POST", credentials: "include" });
    const data = await response.json().catch(() => ({}));
    clearAuthSession();
    return Number(data?.revokedCount) || 0;
  } catch {
    clearAuthSession();
    return 0;
  }
}

export interface DeviceSession {
  id: string;
  sessionId: string;
  deviceLabel: string | null;
  ipAddress: string | null;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
  active: boolean;
}

export async function fetchDeviceSessions(): Promise<DeviceSession[]> {
  if (!isBrowser()) return [];
  try {
    const response = await fetch("/api/auth/sessions", { credentials: "include" });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data?.sessions) ? data.sessions : [];
  } catch {
    return [];
  }
}

export async function revokeDeviceSession(id: string): Promise<boolean> {
  if (!isBrowser()) return false;
  try {
    const response = await fetch(`/api/auth/sessions/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function renameDeviceSession(id: string, label: string): Promise<boolean> {
  if (!isBrowser()) return false;
  try {
    const response = await fetch(`/api/auth/sessions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
