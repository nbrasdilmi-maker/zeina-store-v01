/**
 * مسودة الدفع المحفوظة في المتصفح.
 * تُستخدم لاستئناف نفس الخطوة بعد الخروج من المتجر والعودة.
 * لا تحتوي على بيانات مالية حساسة سوى روابط إثباتات الرفع التي يملكها العميل.
 */
export interface CheckoutDraft {
  /** قديم/للتوافق فقط — المفتاح الفعلي صار في zeina_order_key_<userId> */
  idempotencyKey?: string;
  step?: "details" | "payment";
  paymentMethod?: "transfer" | "wallet" | "cod" | null;
  selectedAccountId?: string;
  transferNumber?: string;
  paymentNote?: string;
  transferReceipt?: string;
  paymentProof?: string;
  notes?: string;
  customerName?: string;
  address?: string;
  phone?: string;
  governorate?: string;
  locationLink?: string;
  shippingMethod?: "auto" | "manual" | "negotiate";
}

function draftKey(userId: string): string {
  return `zeina_checkout_draft_${userId}`;
}

/**
 * F2/F3: مفتاح الطلب مشتق من بصمة السلة، لا يُخزَّن كسرّ ولا كتوكن.
 * التوكنات تبقى في كوكي HttpOnly خارج متناول JavaScript.
 * ORDER_KEY_STORAGE_PREFIX يُستخدم فقط لتنظيف مفتاح قديم من إصدار سابق.
 */
const ORDER_KEY_STORAGE_PREFIX = "zeina_order_key_";
interface FingerprintItem {
  /** معرّف ثابت لعنصر السلة — يمنع عودة المفتاح القديم لو أُعيدت إضافة المنتج لاحقاً */
  id?: string;
  productId: string;
  quantity: number;
  color?: string | null;
}

/** بصمة غير سرية: تتغيّر فقط بتغيّر السلة أو المستخدم، فتُولّد مفتاحاً جديداً. */
export function cartFingerprint(userId: string, items: FingerprintItem[]): string {
  const parts = (items || [])
    .map(
      (item) =>
        `${item.id ?? ""}:${item.productId}:${item.quantity}:${item.color ?? ""}`,
    )
    .sort();
  const raw = `${userId}|${parts.join("|")}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function loadCheckoutDraft(userId: string): CheckoutDraft | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutDraft | null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCheckoutDraft(userId: string, draft: CheckoutDraft): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      draftKey(userId),
      JSON.stringify({ ...draft, savedAt: Date.now() }),
    );
  } catch {
    /* التخزين قد يكون ممتلئاً — لا نُفشل الطلب بسبب المسودة */
  }
}

export function clearCheckoutDraft(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(draftKey(userId));
  } catch {
    /* تجاهل */
  }
}

/**
 * ملف عميل دائم (منفصل عن المسودة): يبقى بعد نجاح الطلب لتسريع تكرار الشراء.
 * يحفظ الاسم/الهاتف/العنوان/المحافظة وطريقة الدفع وحساب المحفظة فقط —
 * عمداً بلا رقم حوالة ولا صور إثبات ولا أي بيانات دفع حساسة.
 */
export interface CheckoutProfile {
  customerName?: string;
  phone?: string;
  address?: string;
  governorate?: string;
  locationLink?: string;
  shippingMethod?: CheckoutDraft["shippingMethod"];
  paymentMethod?: CheckoutDraft["paymentMethod"];
  selectedAccountId?: string;
}

function profileKey(userId: string): string {
  return `zeina_checkout_profile_${userId}`;
}

export function loadCheckoutProfile(userId: string): CheckoutProfile | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(profileKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutProfile | null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCheckoutProfile(userId: string, profile: CheckoutProfile): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      profileKey(userId),
      JSON.stringify({ ...profile, savedAt: Date.now() }),
    );
  } catch {
    /* التخزين قد يكون ممتلئاً — لا نُفشل الدفع بسبب الملف المحلي */
  }
}

export function clearCheckoutProfile(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(profileKey(userId));
  } catch {
    /* تجاهل */
  }
}

/** يُستدعى مع تفريغ السلة لتنظيف أي مفتاح قديم محفوظ من إصدار سابق فقط. */
export function clearOrderIdempotencyKey(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(ORDER_KEY_STORAGE_PREFIX + userId);
  } catch {
    /* تجاهل */
  }
}

function hash32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * F3: المفتاح مشتق من (المستخدم + بصمة السلة) — نفس المدخلات تعطي نفس المفتاح
 * في كل تبويب وفي كل إعادة محاولة، بلا قراءة/كتابة متنافستين. ليس سراً ولا توكن.
 */
function deriveIdempotencyKey(userId: string, fingerprint: string): string {
  const raw = `zeina|${userId}|${fingerprint}`;
  return [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]
    .map((seed) => hash32(raw, seed).toString(16).padStart(8, "0"))
    .join("");
}

export function getOrderIdempotencyKey(
  userId: string,
  items: FingerprintItem[],
): string {
  if (typeof window === "undefined" || !userId) {
    throw new Error("تعذر تجهيز مفتاح الطلب");
  }
  return deriveIdempotencyKey(userId, cartFingerprint(userId, items));
}
