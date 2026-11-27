/**
 * توليد بريد آلي لحسابات الكابتن بنفس فكرة المولّد الحالي
 * (تحويل الحروف العربية إلى نظيرتها اللاتينية) مع نطاق زينة.
 */
const CHAR_MAP: Record<string, string> = {
  "أ": "a", "إ": "i", "آ": "a", "ب": "b", "ت": "t", "ث": "th",
  "ج": "j", "ح": "h", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r",
  "ز": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t",
  "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q", "ك": "k",
  "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "w", "ي": "y",
  "ى": "a", "ة": "h", "ؤ": "u", "ئ": "y",
};

export function generateCaptainEmail(fullName: string): string {
  const clean = fullName
    .split("")
    .map((char) => CHAR_MAP[char] || char)
    .join("")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9]/g, "");

  const base = clean || "captain";
  const suffix = Math.floor(100 + Math.random() * 900);
  const domain = process.env.NEXT_PUBLIC_EMAIL_DOMAIN || "zeina-store.com";
  return `${base}.${suffix}@${domain}`;
}
