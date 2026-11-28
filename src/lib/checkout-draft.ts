/**
 * مسودة الدفع المحفوظة في المتصفح.
 * تُستخدم لاستئناف نفس الخطوة بعد الخروج من المتجر والعودة.
 * لا تحتوي على بيانات مالية حساسة سوى روابط إثباتات الرفع التي يملكها العميل.
 */
export interface CheckoutDraft {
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
