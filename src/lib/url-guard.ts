import https from "node:https";
import net, { isIP } from "node:net";
import { lookup } from "node:dns/promises";

/**
 * SEC-080 / AUD-1A-06 — SSRF guard for server-side image fetching.
 *
 * Policy:
 * - https only (no http, file, data, ftp, ...).
 * - no embedded credentials.
 * - reject loopback/private/link-local/metadata/multicast addresses,
 *   including every address a DNS name resolves to (IPv4 and IPv6, including
 *   IPv4-mapped, 6to4, Teredo and NAT64 forms).
 * - pin the connection to the address that was validated: DNS is resolved
 *   once here, and the actual HTTPS request uses a custom `lookup` callback
 *   that always returns that address. This closes the DNS-rebinding TOCTOU.
 *
 * Known residual limitation: a proxy in front of this process could still
 * re-resolve; this module guarantees the address used by the Node socket.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const IMAGE_FETCH_TIMEOUT_MS = 10_000;
export const MAX_REDIRECTS = 3;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
]);

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan"];

export class UrlGuardError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "UrlGuardError";
    this.status = status;
  }
}

export interface SafeTarget {
  url: URL;
  /** العنوان الذي تحقّقنا منه والذي سيستخدمه الاتصال الفعلي. */
  address: string;
}

function isIpv4Literal(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function isPrivateIPv4(ip: string): boolean {
  if (!isIpv4Literal(ip)) return true; // fail closed
  const parts = ip.split(".").map((part) => Number(part));
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // this-network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 192 && b === 0) return true; // 192.0.0/16 (IETF + TEST-NET-1)
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51) return true; // TEST-NET-2
  if (a === 203 && b === 0) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function ipv4FromHexPair(high: string, low: string): string {
  const hi = parseInt(high, 16);
  const lo = parseInt(low, 16);
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

/** استخراج IPv4 المضمّن في عناوين IPv6 الخاصة (mapped / 6to4 / Teredo / NAT64). */
function embeddedIpv4(lower: string): string | null {
  const dotted = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return dotted[1];

  const tokens = lower.split(":");
  const last = tokens[tokens.length - 1];
  if (last && last.includes(".") && isIpv4Literal(last)) return last;

  const tail = tokens.slice(-2);
  const hasHexTail = tail.length === 2 && tail.every((x) => /^[0-9a-f]{1,4}$/.test(x));

  // ::ffff:7f00:1  /  0:0:0:0:0:ffff:7f00:1
  if (hasHexTail && tokens[tokens.length - 3] === "ffff") {
    return ipv4FromHexPair(tail[0], tail[1]);
  }
  // 6to4 — 2002:0a00:0001::
  const sixToFour = lower.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})/);
  if (sixToFour) return ipv4FromHexPair(sixToFour[1], sixToFour[2]);
  // NAT64 — 64:ff9b::7f00:1
  const nat64 = lower.match(/^64:ff9b:(?:[0-9a-f]{1,4}:)*([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (nat64) return ipv4FromHexPair(nat64[1], nat64[2]);
  // Teredo — 2001:0::xxxx:xxxx
  if (/^2001:0(?:000)?:?/.test(lower) && hasHexTail) {
    return ipv4FromHexPair(tail[0], tail[1]);
  }
  return null;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];

  if (lower === "::" || lower === "::1") return true;

  const embedded = embeddedIpv4(lower);
  if (embedded && isPrivateIPv4(embedded)) return true;

  // صيغ خاصة يصعب تحليلها ⇒ نرفضها تحقّقاً من مبدأ fail-closed.
  if (/^2002:/.test(lower) && !embedded) return true; // 6to4
  if (/^64:ff9b/.test(lower) && !embedded) return true; // NAT64
  if (/^2001:0(?:000)?:?/.test(lower) && !embedded) return true; // Teredo

  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // fc00::/7
  if (/^fe[89ab]/.test(lower) || /^fe[c-f]/.test(lower)) return true; // fe80::/10 + fec0::/10
  if (lower.startsWith("ff")) return true; // multicast
  return false;
}

/** True when the literal IP must never be fetched by the server. */
export function isBlockedIp(ip: string): boolean {
  const version = isIP(ip.replace(/^\[|\]$/g, ""));
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) return isPrivateIPv6(ip);
  return true; // not an IP literal → fail closed for callers that expect one
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * Validate a caller-supplied URL and every address its host resolves to.
 * Returns the address that must be pinned for the actual connection.
 * Throws UrlGuardError(400) on any unsafe input.
 */
export async function assertSafeRemoteUrl(raw: string): Promise<SafeTarget> {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) {
    throw new UrlGuardError("رابط الصورة غير صالح");
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlGuardError("رابط الصورة غير صالح");
  }

  if (url.protocol !== "https:") {
    throw new UrlGuardError("يُسمح فقط بروابط https لصور المنتجات");
  }
  if (url.username || url.password) {
    throw new UrlGuardError("رابط الصورة غير صالح");
  }

  const rawHost = url.hostname.toLowerCase();
  const hostname =
    rawHost.startsWith("[") && rawHost.endsWith("]")
      ? rawHost.slice(1, -1)
      : rawHost;

  if (isBlockedHostname(hostname)) {
    throw new UrlGuardError("رابط الصورة يشير إلى عنوان غير مسموح");
  }

  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new UrlGuardError("رابط الصورة يشير إلى عنوان غير مسموح");
    }
    return { url, address: hostname };
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new UrlGuardError("تعذّر التحقق من نطاق رابط الصورة");
  }

  if (addresses.length === 0) {
    throw new UrlGuardError("تعذّر التحقق من نطاق رابط الصورة");
  }
  // كل العناوين يجب أن تكون آمنة؛ لا يكفي عنوان واحد.
  if (addresses.some((entry) => isBlockedIp(entry.address))) {
    throw new UrlGuardError("رابط الصورة يشير إلى عنوان غير مسموح");
  }

  return { url, address: addresses[0].address };
}

/**
 * AUD-1A-06 — HTTPS request pinned to the validated IP.
 *
 * Node's default fetch would resolve DNS a second time (rebinding window).
 * Here the `lookup` callback always yields the pre-validated address, so the
 * socket can only connect there, while TLS SNI/Host still use the original
 * hostname (public HTTPS sources keep working).
 */
export function fetchPinnedUrl(
  target: SafeTarget,
  init: { signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<Response> {
  const family = isIP(target.address);
  if (family === 0) {
    return Promise.reject(new UrlGuardError("عنوان غير صالح للاتصال"));
  }

  return new Promise<Response>((resolve, reject) => {
    const req = https.request(
      target.url,
      {
        method: "GET",
        // لا إعادة استخدام اتصال_pool: قد يعود اتصال أُقيم لعنوان مختلف سابقاً.
        agent: false,
        headers: {
          Accept: "image/*",
          "Accept-Encoding": "identity",
          ...init.headers,
        },
        lookup: (hostname, options, callback) => {
          // Node يطلب أحياناً كل العناوين (options.all) أحياناً عنواناً واحداً.
          if (options && (options as { all?: boolean }).all) {
            (callback as (err: Error | null, addresses: Array<{ address: string; family: number; host?: string }>) => void)(
              null,
              [{ address: target.address, family, host: hostname }],
            );
            return;
          }
          (callback as (err: Error | null, address: string, family: number) => void)(
            null,
            target.address,
            family,
          );
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        let settled = false;
        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          res.destroy();
          reject(err);
        };

        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          // حد صارم أثناء القراءة؛ readCapped في المتصل يعيد فرض الحد النهائي.
          if (total > MAX_IMAGE_BYTES + 1) {
            fail(new UrlGuardError("حجم المحتوى يتجاوز الحد المسموح", 413));
            return;
          }
          chunks.push(chunk);
        });
        res.on("error", fail);
        res.on("end", () => {
          if (settled) return;
          settled = true;
          const headers = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) {
              value.forEach((v) => headers.append(key, v));
            } else if (value !== undefined) {
              headers.set(key, String(value));
            }
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode ?? 502,
              headers,
            }),
          );
        });
      },
    );

    req.on("error", reject);
    if (init.signal) {
      if (init.signal.aborted) {
        req.destroy(new Error("aborted"));
      } else {
        init.signal.addEventListener("abort", () => req.destroy(new Error("aborted")), {
          once: true,
        });
      }
    }
    req.setTimeout(IMAGE_FETCH_TIMEOUT_MS, () =>
      req.destroy(new Error("image fetch timeout")),
    );
    req.end();
  });
}
