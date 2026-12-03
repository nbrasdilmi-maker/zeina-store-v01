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

/**
 * نطاقات Cloudflare لتأكيد أن الطلب جاء فعلاً من الحافة.
 * التحديث من: https://www.cloudflare.com/ips-v4  ·  https://www.cloudflare.com/ips-v6
 * تُستخدم فقط للتحقق من العنوان الذي كتبه nginx (X-Real-IP) — لا نثق بادعاء العميل.
 */
const CLOUDFLARE_V4 = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
  "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
  "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
  "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
];
const CLOUDFLARE_V6 = [
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32",
  "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
];

function ipv4Number(ip: string): number {
  const parts = ip.split(".").map(Number);
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function inV4Cidr(ip: string, cidr: string): boolean {
  const [network, bitsText] = cidr.split("/");
  const bits = Number(bitsText);
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(ip) & mask) === (ipv4Number(network) & mask);
}

/** توسيع IPv6 إلى 8 مجموعات من 16 بت (يتعامل مع :: و IPv4 مدفوع). */
function ipv6Groups(ip: string): number[] | null {
  let value = ip.toLowerCase().split("%")[0];
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  const halves = value.split("::");
  if (halves.length > 2) return null;

  const parse = (part: string): number[] => {
    if (!part) return [];
    const groups: number[] = [];
    for (const group of part.split(":").filter(Boolean)) {
      if (group.includes(".")) {
        if (!isIpv4(group)) return [];
        const [a, b, c, d] = group.split(".").map(Number);
        groups.push((a << 8) | b, (c << 8) | d);
      } else {
        const n = parseInt(group, 16);
        if (!Number.isFinite(n) || n < 0 || n > 0xffff) return [];
        groups.push(n);
      }
    }
    return groups;
  };

  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  if (halves.length === 2 ? left.length + right.length > 8 : left.length !== 8) return null;
  const result = [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
  return result.length === 8 ? result : null;
}

function inV6Cidr(ip: string, cidr: string): boolean {
  const [network, bitsText] = cidr.split("/");
  const ipGroups = ipv6Groups(ip);
  const netGroups = ipv6Groups(network);
  if (!ipGroups || !netGroups) return false;
  const bits = Number(bitsText);
  const whole = Math.floor(bits / 16);
  const rest = bits % 16;
  for (let i = 0; i < whole; i += 1) {
    if (ipGroups[i] !== netGroups[i]) return false;
  }
  if (rest === 0) return true;
  const mask = (0xffff << (16 - rest)) & 0xffff;
  return (ipGroups[whole] & mask) === (netGroups[whole] & mask);
}

function isCloudflareIp(ip: string): boolean {
  return isIpv4(ip)
    ? CLOUDFLARE_V4.some((cidr) => inV4Cidr(ip, cidr))
    : CLOUDFLARE_V6.some((cidr) => inV6Cidr(ip, cidr));
}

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
  if (realIp) {
    // خلف Cloudflare: nginx يكتب عنوان الحافة في X-Real-IP، والزائر الحقيقي
    // في CF-Connecting-IP. لا نثق بالأخير إلا إن كان الطلب فعلاً من نطاقات CF.
    if (isCloudflareIp(realIp)) {
      const cfIp = normalizeClientIp(request.headers.get("cf-connecting-ip"));
      if (cfIp) return cfIp;
    }
    return realIp;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // nginx يضيف العنوان الحقيقي في آخر القائمة ⇒ نقرأ من اليمين.
    for (const part of forwarded.split(",").reverse()) {
      const ip = normalizeClientIp(part);
      if (!ip) continue;
      if (isCloudflareIp(ip)) {
        const cfIp = normalizeClientIp(request.headers.get("cf-connecting-ip"));
        if (cfIp) return cfIp;
      }
      return ip;
    }
  }

  return UNKNOWN_CLIENT_IP;
}
