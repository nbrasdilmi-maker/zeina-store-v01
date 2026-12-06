/**
 * زينة ستور — عميل API موحّد
 * - fetchWithAuth: يضيف توكن الدخول تلقائياً ويجدّده عند الحاجة.
 * - hasPermission: يقرأ الصلاحيات الفعلية المحمّلة من الخادم (نفس المحرك).
 */
import { getAuthToken, readAnyUser, refreshAccessToken } from "@/lib/client-session";

/** طلب API مع توكن الدخول تلقائياً */
export async function fetchWithAuth(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  const token = getAuthToken();
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { ...options, headers, credentials: "include" });
  // SEC-029: لو انتهى المفتاح الصغير، جدّده بهدوء وأعد الطلب مرة واحدة.
  if (response.status === 401 && typeof url === "string" && url.startsWith("/api/")) {
    const renewed = await refreshAccessToken();
    if (renewed) {
      return fetch(url, { ...options, headers, credentials: "include" });
    }
  }
  return response;
}

/** أسماء الصلاحيات المسموح استخدامها من الواجهة (متوافقة مع الكتالوج). */
export type AppPermission =
  | "viewOrders"
  | "receiveOrders"
  | "manageOrders"
  | "confirmPayments"
  | "transferOrders"
  | "viewProducts"
  | "manageProducts"
  | "manageCategories"
  | "viewGovernorates"
  | "createGovernorates"
  | "updateGovernorates"
  | "deleteGovernorates"
  | "manageGovernorates"
  | "viewUsers"
  | "manageUsers"
  | "createUsers"
  | "manageMerchants"
  | "manageBanners"
  | "manageAds"
  | "manageNewsTicker"
  | "manageBundles"
  | "manageStorage"
  | "ads.banners.delete"
  | "ads.promos.delete"
  | "ads.bundles.delete"
  | "storage.delete"
  | "viewReports"
  | "manageExpenses"
  | "manageInvoices"
  | "managePaymentAccounts"
  | "manageStaff"
  | "manageSettings"
  | "viewCaptains"
  | "viewCaptainStatus"
  | "assignCaptain"
  | "selectCaptain"
  | "changeCaptain"
  | "cancelCaptainAssignment"
  | "reassignCaptain"
  | "viewDeliveryFees"
  | "setDeliveryFee"
  | "modifyDeliveryFee"
  | "collectDeliveryFee";

let cachedPermissions: Set<string> | null = null;

/** تُحدَّث من الخادم عند تسجيل الدخول/تحميل التطبيق. */
export function setMyPermissions(list: string[]): void {
  cachedPermissions = new Set(list);
}

export function clearMyPermissions(): void {
  cachedPermissions = null;
}

/** يجلب الصلاحيات الفعلية من الخادم ويخزّنها في الذاكرة. */
export async function loadMyPermissions(force = false): Promise<string[]> {
  if (cachedPermissions && !force) return [...cachedPermissions];
  if (typeof window === "undefined") return [];

  const response = await fetchWithAuth("/api/me/permissions", {
    cache: "no-store",
  });
  if (!response.ok) {
    cachedPermissions = new Set();
    return [];
  }

  const data = await response.json().catch(() => ({ permissions: [] }));
  const list = Array.isArray(data?.permissions)
    ? data.permissions.filter((p: unknown): p is string => typeof p === "string")
    : [];
  cachedPermissions = new Set(list);
  return list;
}

/** فحص متزامن سريع — يعتمد على ما حمّلناه من الخادم. */
export function hasPermission(permission: AppPermission): boolean {
  if (typeof window === "undefined") return false;
  if (!readAnyUser()) return false;
  return cachedPermissions?.has(permission) ?? false;
}
