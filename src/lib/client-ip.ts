/**
 * AUD-1A-05 — استخراج عنوان IP الموثوق من خلف البروكسي العكسي.
 *
 * إعداد nginx الفعلي (deploy/nginx/nginx.conf):
 *   proxy_set_header X-Real-IP $remote_addr;
 *   proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
 *
 * therefore:
 *  1) `X-Real-IP` يكتبه nginx من `$remote_addr` (يستبدل أي قيمة يرسلها العميل)
 *     ⇒ هو المصدر الموثوق الأول.
 *  2) `X-Forwarded-For` يُلحق به nginx عنوان `$remote_addr` في **آخر** العناصر
 *     ⇒ نقرأ من اليمين لا من اليسار (العناصر اليسرى قابلة للتزوير).
 *  3) إن غابا معاً نستخدم مفتاحاً ثابتاً `unknown` (fail-closed: لا نثق بأي رأس
 *     من العميل، ونجمع هذه الحالات في دلو واحد) بدل افتراض 127.0.0.1.
 *
 * المodule بلا أي استيراد من Node حتى يعمل في Edge middleware أيضاً.
 */

export const UNKNOWN_CLIENT_IP = "unknown";

function isIpv4(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function isIpv6(value: string): boolean {
  let v = value.toLowerCase();
  if (v.startsWith("[") && v.endsWith("]")) v = v.slice(1, -1);
  v = v.split("%")[0]; // نطاق_zone غير مطلوب للمفتاح
  if (!v || v.length > 45 || !/^[0-9a-f:.]+$/.test(v) || !v.includes(":")) {
    return false;
  }

  const groups = v.split("::");
  if (groups.length > 2) return false;

  const count = (s: string) => (s === "" ? 0 : s.split(":").filter(Boolean).length);
  const left = count(groups[0]);
  const right = groups.length === 2 ? count(groups[1]) : 0;
  if (groups.length === 2 ? left + right > 7 : left !== 8) return false;

  for (const g of [...groups[0].split(":"), ...(groups[1]?.split(":") ?? [])]) {
    if (g === "") continue;
    // يسمح بجزء IPv4 مدفوع في نهاية العنوان مثل ::ffff:192.0.2.1
    if (g.includes(".")) {
      if (!isIpv4(g)) return false;
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/.test(g)) return false;
  }
  return true;
}

/** يُعيد العنوان الموثوق به أو null إذا كان الراس غير صالح. */
export function normalizeClientIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (value.includes("[") && value.includes("]")) {
    const m = value.match(/^\[([^\]]+)\](?::\d+)?$/);
    if (m) value = m[1];
  }
  if (!value || value.includes(",") || /\s/.test(value)) return null;
  if (isIpv4(value)) return value;
  if (isIpv6(value)) return value.toLowerCase();
  return null;
}

/** عنوان العميل الذي تؤكده البنية التحتية (وليس ما يدّعي العميل بنفسه). */
export function getTrustedClientIp(request: {
  headers: Headers;
}): string {
  const realIp = normalizeClientIp(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // nginx يضيف العنوان الحقيقي في آخر القائمة ⇒ نقرأ من اليمين.
    for (const part of forwarded.split(",").reverse()) {
      const ip = normalizeClientIp(part);
      if (ip) return ip;
    }
  }

  return UNKNOWN_CLIENT_IP;
}
