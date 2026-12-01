import { getTrustedClientIp } from "@/lib/client-ip";
/**
 * 🔒 Security Proxy - SECURED VERSION v2.0
 * Enhanced CORS + Security Headers + Rate Limiting
 */
import { NextRequest, NextResponse } from "next/server";

const securityConfig = {
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS || "http://localhost:3000"
  ).split(","),
  // refresh مسار استباقي متكرر لكل جلسة — حدّ مستقل أعلى كي لا يُقفل
  // تجديد الجلسة (وبالتالي جلب الطلبات) بسبب تسجيلات/تحديثات أخرى من نفس IP.
  rateLimits: { general: 100, auth: 10, refresh: 60, upload: 5 },
};
const rateStore = new Map<string, { count: number; resetTime: number }>();
// حظر مؤقت (15 دقيقة) بدل حظر دائم — يمنع إقفال المتجر بالكامل بسبب خطأ تصنيف.
const blockedIPs = new Map<string, number>();
const BLOCK_TTL_MS = 15 * 60 * 1000;
// أصول Next.js والشارات تحتوي أحياناً على `--` في أسماء الملفات — لا تُفحص كتهديد.
const STATIC_PREFIXES = [
  "/_next/", "/sw.js", "/favicon", "/icons/", "/uploads/", "/zeina-", "/manifest.json",
];

function getClientIP(r: NextRequest): string {
  return getTrustedClientIp(r);
}

function checkRate(ip: string, type = "general") {
  const now = Date.now();
  const k = `${type}:${ip}`;
  const max = securityConfig.rateLimits[type] || 100;
  let r = rateStore.get(k);
  if (!r || now > r.resetTime) {
    rateStore.set(k, { count: 1, resetTime: now + 60000 });
    return { allowed: true, remaining: max - 1 };
  }
  r.count++;
  return { allowed: r.count <= max, remaining: Math.max(0, max - r.count) };
}

function logSec(type, ip, req, details?) {
  console.warn(
    `[PROXY] ${type}`,
    JSON.stringify({
      ts: new Date().toISOString(),
      ip,
      url: req.nextUrl.pathname,
      method: req.method,
      details,
    }),
  );
}

export default function proxy(req: NextRequest) {
  const ip = getClientIP(req);
  const path = req.nextUrl.pathname;

  // SEC-GUIDE 1: حماية CSRF — MUST run before the dev-mode early return.
  if (
    path.startsWith("/api/") &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)
  ) {
    const origin = req.headers.get("origin");
    if (origin) {
      let allowed = false;
      try {
        allowed = new URL(origin).host === (req.headers.get("host") || "");
      } catch {
        allowed = false;
      }
      if (!allowed) {
        allowed = securityConfig.allowedOrigins.some((o) => {
          try {
            return new URL(o.trim()).origin === new URL(origin).origin;
          } catch {
            return o.trim() === origin;
          }
        });
      }
      if (!allowed) {
        logSec("CSRF_BLOCKED", ip, req, { origin });
        return new NextResponse("Forbidden", { status: 403 });
      }
    }
  }

  // Development mode - secure CORS (no wildcard with credentials)
  if (process.env.NODE_ENV === "development") {
    const res = NextResponse.next();
    if (path.startsWith("/api/")) {
      const origin = req.headers.get("origin");
      const allowed =
        !origin ||
        securityConfig.allowedOrigins.some((o) => {
          try {
            return new URL(o.trim()).origin === new URL(origin).origin;
          } catch {
            return o.trim() === origin;
          }
        });
      if (allowed) {
        res.headers.set(
          "Access-Control-Allow-Origin",
          origin || securityConfig.allowedOrigins[0],
        );
        res.headers.set(
          "Access-Control-Allow-Methods",
          "GET,POST,PUT,DELETE,OPTIONS",
        );
        res.headers.set(
          "Access-Control-Allow-Headers",
          "Content-Type,Authorization",
        );
      }
    }
    return res;
  }

  // OPTIONS preflight
  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 204 });
    res.headers.set(
      "Access-Control-Allow-Origin",
      req.headers.get("origin") || securityConfig.allowedOrigins[0],
    );
    res.headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,DELETE,OPTIONS",
    );
    return res;
  }

  // IP Blocking — ينتهي تلقائياً بعد BLOCK_TTL_MS
  const blockedUntil = blockedIPs.get(ip);
  if (blockedUntil) {
    if (Date.now() > blockedUntil) {
      blockedIPs.delete(ip);
    } else {
      logSec("BLOCKED", ip, req);
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  // Suspicious patterns check
  // -- أُزيل من الفحص: أسماء ملفات Next.js الحقيقية تحتوي `--` (مثل 0t3q--j3r2~xg.js)
  // -- ولا يُفحص سوى مسارات API للكلمات الخطرة، مع تجاهل الأصول الثابتة تماماً.
  const isStaticAsset = STATIC_PREFIXES.some((p) => path.startsWith(p));
  const query = req.nextUrl.search || "";
  if (!isStaticAsset) {
    if (/<script|javascript:/i.test(path)) {
      blockedIPs.set(ip, Date.now() + BLOCK_TTL_MS);
      logSec("SUSPICIOUS", ip, req);
      return new NextResponse("Bad Request", { status: 400 });
    }
    if (path.startsWith("/api/") && /\b(?:SELECT|UNION|DROP)\b|--/i.test(query)) {
      blockedIPs.set(ip, Date.now() + BLOCK_TTL_MS);
      logSec("SUSPICIOUS_QUERY", ip, req);
      return new NextResponse("Bad Request", { status: 400 });
    }
  }

  // Rate limiting for API
  if (path.startsWith("/api/")) {
    const rl = checkRate(
      ip,
      path.includes("/auth/refresh")
        ? "refresh"
        : path.includes("/auth/")
          ? "auth"
          : path.includes("/upload")
            ? "upload"
            : "general",
    );
    if (!rl.allowed) {
      logSec("RATE_LIMITED", ip, req);
      return new NextResponse(
        JSON.stringify({ error: "تم تجاوز حد الطلبات" }),
        {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": "60" },
        },
      );
    }
  }

  const response = NextResponse.next();

  // Security Headers
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1;mode=block");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(),microphone=(),geolocation=()",
  );

  // ----- Content Security Policy (مُشدَّدة) -----
  // connect-src: نفس المصدر + خادم اللحظية الداخلي (Socket.io) فقط.
  // أزلنا pusher/imagekit لأن الخدمات صارت داخلية.
  const realtimeOrigin = (() => {
    try {
      const url = process.env.NEXT_PUBLIC_REALTIME_URL;
      if (!url) return "";
      const parsed = new URL(url);
      return `${parsed.protocol === "https:" ? "wss:" : "ws:"}//${parsed.host}`;
    } catch {
      return "";
    }
  })();

  const connectSrc = [
    "'self'",
    "ws:",
    "wss:",
    realtimeOrigin,
    ...securityConfig.allowedOrigins.map((o) => o.trim()).filter(Boolean),
  ]
    .filter(Boolean)
    .join(" ");

  const scriptSrc =
    process.env.NODE_ENV === "production"
      ? "'self' 'unsafe-inline'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";

  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      `connect-src ${connectSrc}`,
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "media-src 'self' blob: https:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "frame-src 'self' https://*.instagram.com https://*.facebook.com",
    ].join("; "),
  );

  if (process.env.NODE_ENV === "production")
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000;includeSubDomains;preload",
    );

  // CORS - Restricted
  if (path.startsWith("/api/")) {
    const origin = req.headers.get("origin");
    if (
      securityConfig.allowedOrigins.some((o) => {
        try {
          if (!origin) return false;
          return new URL(o.trim()).origin === new URL(origin).origin;
        } catch {
          return o.trim() === origin;
        }
      }) ||
      !origin
    ) {
      response.headers.set(
        "Access-Control-Allow-Origin",
        origin || securityConfig.allowedOrigins[0],
      );
    }
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,DELETE,OPTIONS",
    );
    response.headers.set("Vary", "Origin");
  }

  response.headers.delete("X-Powered-By");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public/).*)"],
};
