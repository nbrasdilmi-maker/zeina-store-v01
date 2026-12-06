/**
 * زينة ستور — كاش قراءة مشترك للكتالوج (Redis مع بديل ذاكرة)
 * ---------------------------------------------------------------------------
 * يُستخدم لتخزين نتائج نقاط الكتالوج العامة فقط — لا بيانات مستخدمين ولا جلسات.
 *
 * القواعد:
 * - Fail-Open: أي عطل في Redis أو تعذّر القراءة ⇒ ننفّذ loader من DB مباشرة.
 * - جيل (generation) واحد مشترك: عند تعديل الأدمن نرفع الجيل ⇒ كل المفاتيح
 *   القديمة تصبح مهملة وتنتهي تلقائياً بـTTL (لا حاجة لمسح مفتاح مفتاح).
 * - لا تُخزَّن استجابات مستخدم مسجّل — يمرّ طلبه إلى DB كما كان تماماً.
 */
import Redis from "ioredis";

let redisPromise: Promise<Redis | null> | null = null;
let lastConnectAttempt = 0;
const CONNECT_COOLDOWN_MS = 5_000;
let memoryGeneration = 0;
const memory = new Map<string, { value: string; expiresAt: number }>();

const GENERATION_KEY = "catalog:generation";
// مع PM2 متعدد النسخ لا يمكن إبطال ذاكرة كل عملية عند تعطل Redis ⇒
// في الإنتاج نعود إلى DB مباشرة بدل تقديم بيانات قديمة. التطوير يحتفظ بالبديل.
const MEMORY_FALLBACK = process.env.NODE_ENV !== "production";

/** اتصال واحد يُنتظر حتى يصبح جاهزاً — لا أوامر قبل اكتمال الاتصال. */
function getRedis(): Promise<Redis | null> {
  if (!redisPromise) {
    // لا نحاول في كل طلب أثناء تعطل Redis — ننتظر فترة هدوء قصيرة.
    if (Date.now() - lastConnectAttempt < CONNECT_COOLDOWN_MS) {
      return Promise.resolve(null);
    }
    lastConnectAttempt = Date.now();
    redisPromise = (async () => {
      const url = process.env.REDIS_URL;
      if (!url) return null;
      try {
        const redis = new Redis(url, {
          lazyConnect: true,
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
          retryStrategy: () => null,
        });
        // صمت مقصود: أي خطأ يُترجم إلى Fail-Open ولا يُطبع في السجلات.
        // نُعيد الضبط كي تُجرى محاولة اتصال جديدة بعد فترة الهدوء.
        redis.on("error", () => {
          redisPromise = null;
          try { redis.disconnect(); } catch { /* تجاهل */ }
        });
        await redis.connect();
        return redis;
      } catch {
        redisPromise = null;
        return null;
      }
    })();
  }
  return redisPromise;
}

async function currentGeneration(): Promise<number> {
  const redis = await getRedis();
  if (redis) {
    try {
      const value = await redis.get(GENERATION_KEY);
      const generation = Number(value || 0);
      if (Number.isFinite(generation)) return generation;
    } catch {
      // نتابع للبديل المحلي
    }
  }
  return memoryGeneration;
}

/** يُستدعى بعد أي تعديل في الكتالوج — تظهر النتيجة الجديدة فوراً للزوار. */
export async function invalidateCatalogCache(): Promise<void> {
  const redis = await getRedis();
  if (redis) {
    try {
      await redis.incr(GENERATION_KEY);
      return;
    } catch {
      // نتابع للبديل المحلي
    }
  }
  memoryGeneration += 1;
  memory.clear();
}

/** قراءة مكاشة: تعيد القيمة المخزّنة أو تنفّذ loader وتخزّن نتيجته. */
export async function cachedJson<T>(
  name: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<T> {
  const generation = await currentGeneration();
  const key = `catalog:${generation}:${name}`;
  const redis = await getRedis();

  // D2: الإنتاج بلا Redis ⇒ لا نُقدّم نسخة قديمة محفوظة في عملية واحدة؛
  // نعود إلى DB مباشرة (بيانات صحيحة ولو أبطأ قليلاً).
  if (!redis && !MEMORY_FALLBACK) return loader();

  if (redis) {
    try {
      const hit = await redis.get(key);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch {
      // Fail-Open: نجرب الذاكرة ثم Loader
    }
  }

  if (MEMORY_FALLBACK) {
    const memoryHit = memory.get(key);
    if (memoryHit && memoryHit.expiresAt > Date.now()) {
      return JSON.parse(memoryHit.value) as T;
    }
  }

  const value = await loader();
  const serialized = JSON.stringify(value);

  if (redis) {
    try {
      await redis.set(key, serialized, "EX", ttlSeconds);
    } catch {
      // فشل Redis لا يمنع التخزين في الذاكرة المحلية
    }
  }

  if (MEMORY_FALLBACK) {
    try {
      if (memory.size > 300) memory.clear();
      memory.set(key, {
        value: serialized,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    } catch {
      // فشل التخزين لا يُفشل الطلب — القيمة تُعاد كما هي.
    }
  }

  return value;
}
