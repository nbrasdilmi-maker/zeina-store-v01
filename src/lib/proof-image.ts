/**
 * تحقق موحّد من رابط/بيانات صورة إثبات الدفع.
 * يُستخدم في إنشاء الطلب وفي إعادة رفع الإثبات — مصدر واحد للحكم.
 */

export const MAX_IMAGE_CHARS = 7_000_000;

export function isSafeProofImage(value: string): boolean {
  if (!value || value.length > MAX_IMAGE_CHARS) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (value.startsWith("https://")) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
    value,
  );
}
