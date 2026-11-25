/**
 * زينة ستور — عميل API موحّد (بديل نظام المحاسبة)
 * - fetchWithAuth: يضيف توكن الدخول تلقائياً
 * - hasPermission: فحص صلاحيات مبسّط حسب الدور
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

/** الصلاحيات الخاصة بمنوحة المحاسبة (أُزيل النظام — نُبقي فحصاً بسيطاً) */
export type AppPermission =
  | "view_dashboard"
  | "view_orders"
  | "manage_products"
  | "manage_inventory"
  | "manage_financials"
  | "manage_users";

const ROLE_PERMISSIONS: Record<string, AppPermission[]> = {
  ADMIN: [
    "view_dashboard",
    "view_orders",
    "manage_products",
    "manage_inventory",
    "manage_financials",
    "manage_users",
  ],
  AGENT: ["view_dashboard", "view_orders", "manage_products"],
  MERCHANT: ["view_dashboard", "view_orders", "manage_products"],
  CUSTOMER: [],
};

/** هل يملك المستخدم صلاحية معيّنة؟ */
export function hasPermission(permission: AppPermission): boolean {
  if (typeof window === "undefined") return false;
  const user = readAnyUser();
  if (!user) return false;
  return (ROLE_PERMISSIONS[user.role] || []).includes(permission);
}
