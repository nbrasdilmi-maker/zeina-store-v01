import { getTrustedClientIp } from "@/lib/client-ip";
/**
 * 🔒 Security Proxy - SECURED VERSION v2.0
 * Enhanced CORS + Security Headers + Rate Limiting
 */
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

const securityConfig = {
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS || "http://localhost:3000"
  ).split(","),
  // refresh مسار استباقي متكرر لكل جلسة — حدّ مستقل أعلى كي لا يُقفل
  // تجديد الجلسة (وبالتالي جلب الطلبات) بسبب تسجيلات/تحديثات أخرى من نفس IP.
  // حدود منفصلة حسب الغرض — لا يستهلك استطلاع الكتالوج حصة تسجيل الدخول
  // ولا تُحجب بطاقات لوحة الأدمن بسبب كثرة الطلبات من نفس العنوان.
  rateLimits: {
    general: 300,
    auth: 40,
    refresh: 120,
    upload: 20,
    ai: 10,
    ordersWrite: 30,
    read: 900,
    // عمليات الكتابة من جلسة أدمن مسجّلة — لا تُجوع بسبب كثرة التحديثات
    adminWrite: 300,
  },
};

/** نقاط القراءة التي تُخدم لوحة الأدمن والمتجر — حصتها منفصلة عن الحساسات. */
const READ_PREFIXES = [
  "/api/products", "/api/categories", "/api/brands", "/api/banners",
  "/api/advertisements", "/api/storefront/new-arrivals", "/api/search-index",
  "/api/stats", "/api/orders", "/api/users", "/api/notifications",
  "/api/reviews", "/api/governorates", "/api/news-ticker", "/api/me/permissions",
  "/api/bundles",
];

type RateGroup =
  | "general"
  | "auth"
  | "refresh"
  | "upload"
  | "ai"
  | "ordersWrite"
  | "read"
  | "adminWrite";

/** هل الطلب قادم من جلسة مسجّلة (كوكي HttpOnly أو عميل API خارجي)؟ */
function hasSessionCredentials(req: NextRequest): boolean {
  if (req.headers.get("authorization")?.startsWith("Bearer ")) return true;
  return /(?:^|;\s*)(access_token|token)=/.test(req.headers.get("cookie") || "");
}

function rateGroupFor(req: NextRequest, path: string): RateGroup {
  if (path.includes("/auth/refresh")) return "refresh";
  if (path.includes("/auth/")) return "auth";
  if (path.includes("/upload")) return "upload";
  if (path.includes("/ai/")) return "ai";
  if (path === "/api/orders" && req.method === "POST") return "ordersWrite";
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    READ_PREFIXES.some((prefix) => path.startsWith(prefix))
  ) {
    return "read";
  }
  // الكتابة من مستخدم مسجّل (حذف/تعديل/إضافة لوحة) لها سلة أوسع من الزائر.
  // المسارات الحساسة (طلبات/دخول/رفع/ذكاء اصطناعي) صُنّفت أعلاه first.
  if (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    hasSessionCredentials(req)
  ) {
    return "adminWrite";
  }
  return "general";
}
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

export default async function proxy(req: NextRequest) {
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
    // توافق البيئات: الحد نفسه يعمل في التطوير أيضاً، باستثناء فحوص الصحة،
    // كي لا يظهر خلل «يعمل محلياً ويفشل في الحاوية» مجدداً.
    if (
      path.startsWith("/api/") &&
      path !== "/api/health" &&
      path !== "/api/admin/health"
    ) {
      const group = rateGroupFor(req, path);
      const limit = securityConfig.rateLimits[group];
      const rl = await checkRateLimit(`proxy:${group}:${ip}`, limit, 60);
      if (!rl.allowed) {
        return new NextResponse(
          JSON.stringify({ error: "تم تجاوز حد الطلبات" }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": String(rl.retryAfterSeconds),
            },
          },
        );
      }
    }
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

  // OPTIONS preflight — ZS-19: لا نعكس أي Origin؛ المسموح فقط ضمن القائمة
  if (req.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 204 });
    const origin = req.headers.get("origin");
    const allowedOrigin = origin
      ? securityConfig.allowedOrigins.find((o) => {
          try {
            return new URL(o.trim()).origin === new URL(origin).origin;
          } catch {
            return o.trim() === origin;
          }
        })
      : undefined;
    if (allowedOrigin) {
      res.headers.set("Access-Control-Allow-Origin", allowedOrigin.trim());
    }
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
    // ZS-13: صيغة دقيقة لا تحجب كلمات عادية (بحث عن منتج اسمه Drop مثلاً)،
    // وبلا حظر IP هنا — الشبكات اليمنية CGNAT تشارك عناوين كثيرة خلف IP واحد.
    let decodedQuery = query;
    try {
      decodedQuery = decodeURIComponent(query);
    } catch {
      /* نبقي النص كما هو */
    }
    if (
      path.startsWith("/api/") &&
      /\bUNION\s+(?:ALL\s+)?SELECT\b|\bDROP\s+TABLE\b|;\s*--/i.test(decodedQuery)
    ) {
      logSec("SUSPICIOUS_QUERY", ip, req);
      return new NextResponse("Bad Request", { status: 400 });
    }
  }

  // فحوص الصحة لا تُعدّ طلبات مستخدم — استثناؤها يمنع وسم الحاوية بـunhealthy
  // عندما يستهلك مصدرٌ آخر حدّ مجموعة أخرى من نفس العنوان.
  const isHealthProbe = path === "/api/health" || path === "/api/admin/health";

  // Rate limiting for API — Redis مشترك بين كل نسخ PM2 (بديل ذاكرة عند تعطله).
  // كل مجموعة مفتاحها الخاص ⇒ لا تأكل نقاط الكتالوج حصة تسجيل الدخول،
  // ولا تُجوع نقاط لوحة الأدمن بسبب استطلاع التقييمات/الإشعارات.
  if (!isHealthProbe && path.startsWith("/api/")) {
    const group = rateGroupFor(req, path);
    const limit = (securityConfig.rateLimits as Record<RateGroup, number>)[group];
    const rl = await checkRateLimit(`proxy:${group}:${ip}`, limit, 60);
    if (!rl.allowed) {
      logSec("RATE_LIMITED", ip, req);
      return new NextResponse(
        JSON.stringify({ error: "تم تجاوز حد الطلبات" }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(rl.retryAfterSeconds),
          },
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

  // ZS-19: لا نسمح بـws:/wss: لأي مضيف. اللحظية تعمل على أصل المتجر نفسه
  // افتراضياً، فنسمح لـws/wss على المضيف الحالي فقط (+ عنوان اللحظية إن حُدّد).
  const socketHost = req.headers.get("host") || req.nextUrl.host;
  const selfSocketOrigins = socketHost
    ? [`ws://${socketHost}`, `wss://${socketHost}`]
    : [];

  const connectSrc = [
    "'self'",
    ...selfSocketOrigins,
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
