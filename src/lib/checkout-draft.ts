/**
 * مسودة الدفع المحفوظة في المتصفح.
 * تُستخدم لاستئناف نفس الخطوة بعد الخروج من المتجر والعودة.
 * لا تحتوي على بيانات مالية حساسة سوى روابط إثباتات الرفع التي يملكها العميل.
 */
export interface CheckoutDraft {
  /** مفتاح ثابت لكل محاولة طلب — يمنع إنشاء طلبين عند إعادة المحاولة */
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

const IDEMPOTENCY_KEY_PATTERN = /^[a-f0-9]{32}$/;

/** مفتاح عشوائي قوي (16 بايت) — لا يستخدم Math.random القابل للتخمين. */
function newIdempotencyKey(): string {
  if (typeof crypto === "undefined" || typeof crypto.getRandomValues !== "function") {
    throw new Error("المتصفح لا يدعم توليد مفتاح آمن للطلب");
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * مفتاح ثابت لكل محاولة دفع: يُحفظ في المسودة ويُعاد إرساله مع كل محاولة.
 * بعد نجاح الطلب تُحذف المسودة ⇒ يُولَّد مفتاح جديد لمحاولة لاحقة.
 */
export function getOrderIdempotencyKey(userId: string): string {
  const draft = loadCheckoutDraft(userId);
  if (draft?.idempotencyKey && IDEMPOTENCY_KEY_PATTERN.test(draft.idempotencyKey)) {
    return draft.idempotencyKey;
  }
  const key = newIdempotencyKey();
  saveCheckoutDraft(userId, { ...(draft || {}), idempotencyKey: key });
  return key;
}
