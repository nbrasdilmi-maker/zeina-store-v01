/**
 * ⚡ خادم اللحظية الداخلي (Socket.io + Redis Adapter)
 * يعمل كعملية مستقلة داخل Docker على المنفذ 3001.
 * - public channel: تحديثات المنتجات/الأقسام/البنرات
 * - user channels: إشعارات المستخدم
 * - role:ADMIN channel: أحداث الإدارة (محظورة لغير الأدمن)
 *
 * ملاحظة: معالج الطلبات يُسجَّل قبل إنشاء Socket.IO حتى لا يتعارض مع
 * معالج المحرك على المسار /socket.io.
 */
import { createServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import jwt from "jsonwebtoken";
import { createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const PORT = Number(process.env.REALTIME_PORT || 3001);
const REDIS_URL = process.env.REDIS_URL || "redis://redis:6379";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "http://localhost:8080")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// ZS-14: حدود اتصالات الزوار (بلا تسجيل دخول) — قناة store:public فقط.
// الاتصال المجهول لا يكلف إلا ذاكرة سوكيت، فالحدود تمنع إغراق الخادم.
const MAX_GUEST_PER_IP = 20;
const MAX_GUEST_TOTAL = 1000;
const guestCountByIp = new Map();
let guestTotal = 0;

function guestIpOf(socket) {
  const fwd = socket.handshake.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim();
  const realIp = socket.handshake.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) return realIp.trim();
  return socket.handshake.address || "unknown";
}

// SEC-GUIDE 4: مصادقة المصافحة + سر داخلي مشتق من JWT_SECRET (لا متغير جديد).
const JWT_SECRET = process.env.JWT_SECRET;
const INTERNAL_SECRET = createHmac("sha256", JWT_SECRET || "missing-secret")
  .update("zeina-realtime-internal")
  .digest("hex");
let db = null;
if (process.env.DATABASE_URL) {
  try { db = new PrismaClient(); } catch (e) { console.error("[realtime] Prisma init:", e?.message); }
}

function cookieValue(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) {
      const value = v.join("=");
      try { return decodeURIComponent(value); } catch { return value; }
    }
  }
  return null;
}

const httpServer = createServer();

/** متغير يُملأ لاحقاً (يُستخدم في البثّ) */
let ioInstance = null;

// ============ معالج الطلبات (قبل إنشاء Socket.IO) ============
httpServer.on("request", async (req, res) => {
  const url = req.url || "";

  // فحص الصحة
  if (url === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({ status: "ok", service: "realtime", port: PORT }),
    );
    return;
  }

  // إطلاق الأحداث (Server → Clients)
  if (req.method === "POST" && url.startsWith("/emit")) {
    // SEC-GUIDE 4: /emit داخلي فقط — لا يمكن لأي عميل خارجي بث أحداث.
    const supplied = req.headers["x-internal-secret"];
    if (typeof supplied !== "string" || supplied !== INTERNAL_SECRET) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "forbidden" }));
      return;
    }
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const { channel, event, payload } = body;

      if (typeof channel !== "string" || typeof event !== "string") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid payload" }));
        return;
      }

      ioInstance?.to(channel).emit(event, payload);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      console.error("[realtime] /emit error:", error?.message || error);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "emit failed" }));
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

// ============ Socket.IO ============
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : true,
    credentials: true,
    methods: ["GET", "POST"],
  },
  path: "/socket.io",
  pingInterval: 25000,
  pingTimeout: 20000,
  transports: ["websocket", "polling"],
});
ioInstance = io;

// ============ Redis Adapter ============
const pubClient = new Redis(REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
});
const subClient = pubClient.duplicate();

Promise.all([pubClient.connect(), subClient.connect()])
  .then(() => {
    io.adapter(createAdapter(pubClient, subClient));
    console.log("[realtime] Redis adapter جاهز");
  })
  .catch((error) => {
    console.error(
      "[realtime] تعذّر الاتصال بـ Redis — سيعمل الخادم بنسخة واحدة:",
      error?.message || error,
    );
  });

// ============ SEC-GUIDE 4: مصادقة المصافحة ============
io.use(async (socket, next) => {
  try {
    if (!JWT_SECRET) return next(new Error("server_misconfigured"));
    const token =
      socket.handshake.auth?.token ||
      cookieValue(socket.handshake.headers.cookie, "access_token");
    if (!token) {
      // ZS-14: لا بيانات اعتماد إطلاقاً ⇒ زائر (GUEST) بقناة store:public فقط.
      // أي توكن موجود لكنه غير صالح لا يهبط لزائر — يبقى مرفوضاً كما كان.
      const ip = guestIpOf(socket);
      if (
        (guestCountByIp.get(ip) || 0) >= MAX_GUEST_PER_IP ||
        guestTotal >= MAX_GUEST_TOTAL
      ) {
        return next(new Error("guest_limit"));
      }
      socket.data.userId = null;
      socket.data.role = "GUEST";
      socket.data.guest = true;
      socket.data.guestIp = ip;
      return next();
    }

    const payload = jwt.verify(token, JWT_SECRET);
    if (!payload?.userId || !payload?.sessionId || !payload?.role) {
      return next(new Error("unauthorized"));
    }

    // تحقق من الجلسة في DB إن كان متاحاً (Docker) — رفض فوري بعد الإبطال.
    // حماية إضافية: إذا كان Prisma Client قديماً بلا نموذج Session نُسجّل
    // السبب بوضوح بدل تحويله إلى "unauthorized" عام يُضلّل التشخيص.
    if (db) {
      if (!db.session) {
        console.error("[realtime] Prisma Client قديم: نموذج Session غير موجود — أعد بناء الصورة");
        return next(new Error("server_misconfigured"));
      }
      try {
        // ZS-14: كاش نتيجة الجلسة 30 ثانية في Redis لتخفيف ضغط القاعدة
        // عند عودة آلاف الاتصالات معاً. الإبطال يسري خلال 30 ثانية كحد أقصى.
        const cacheKey = "rt:sess:" + payload.sessionId;
        const cached = await Promise.race([
          pubClient.get(cacheKey).catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), 250)),
        ]);
        if (!cached) {
          const session = await db.session.findUnique({
            where: { sessionId: payload.sessionId },
          });
          if (!session || session.revokedAt || session.expiresAt <= new Date()) {
            return next(new Error("session_revoked"));
          }
          await pubClient.set(cacheKey, "1", "EX", 30).catch(() => undefined);
        }
      } catch (error) {
        console.error("[realtime] فشل التحقق من الجلسة:", error?.message || error);
        return next(new Error("unauthorized"));
      }
    }

    socket.data.userId = payload.userId;
    socket.data.role = payload.role;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});

// ============ الأحداث ============
io.on("connection", (socket) => {
  // ZS-14: حساب اتصالات الزوار الفعلية + انضمام تلقائي للقناة العامة فقط.
  if (socket.data.guest) {
    const ip = socket.data.guestIp;
    if (
      (guestCountByIp.get(ip) || 0) >= MAX_GUEST_PER_IP ||
      guestTotal >= MAX_GUEST_TOTAL
    ) {
      socket.disconnect(true);
      return;
    }
    guestCountByIp.set(ip, (guestCountByIp.get(ip) || 0) + 1);
    guestTotal++;
    socket.join("store:public");
  }
  console.log(`[realtime] عميل متصل: ${socket.id}`);

  socket.on("join", (channel) => {
    if (typeof channel !== "string" || channel.length > 120) return;
    // SEC-GUIDE 4: لا انضمام لغرفة مستخدم آخر (SEC-053).
    // SEC-053: لا توجد غرف محادثة في النظام الحالي (لا جداول ولا APIs)،
    // لذا يُمنع الانضمام إلى أي قناة conversation:* منعاً قاطعاً.
    // ZS-14: الزائر (GUEST) لا ينضم إلا للقناة العامة — قطعاً.
    const allowed = socket.data.guest
      ? channel === "store:public"
      : channel === "store:public" ||
        channel === `user:${socket.data.userId}` ||
        (channel === "role:ADMIN" && socket.data.role === "ADMIN");
    if (!allowed) {
      console.warn(`[realtime] refused join ${channel} by ${socket.data.userId}`);
      return;
    }
    socket.join(channel);
  });

  socket.on("leave", (channel) => {
    if (typeof channel !== "string") return;
    socket.leave(channel);
  });

  // الأحداث المسموح للعميل إطلاقها فقط — كل شيء آخر يُرفض.
  const CLIENT_EVENTS = new Set(["client-typing"]);
  const relayToJoinedRooms = (event, payload) => {
    if (!CLIENT_EVENTS.has(event)) return;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
    if (JSON.stringify(payload).length > 4096) return;
    for (const room of socket.rooms) {
      if (room === socket.id) continue;
      socket.to(room).emit(event, payload);
    }
  };

  socket.on("client-typing", (payload) => {
    if (socket.data.guest) return; // ZS-14: الزوار للاستقبال فقط.
    relayToJoinedRooms("client-typing", payload);
  });

  socket.on("disconnect", (reason) => {
    if (socket.data.guest) {
      const ip = socket.data.guestIp;
      const current = guestCountByIp.get(ip) || 0;
      if (current <= 1) guestCountByIp.delete(ip);
      else guestCountByIp.set(ip, current - 1);
      guestTotal = Math.max(0, guestTotal - 1);
    }
    console.log(`[realtime] عميل غادر: ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`[realtime] خادم اللحظية يعمل على المنفذ ${PORT}`);
});

const shutdown = async () => {
  console.log("[realtime] إيقاف...");
  io.close();
  httpServer.close();
  await Promise.allSettled([pubClient.quit(), subClient.quit()]);
  process.exit(0);
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
