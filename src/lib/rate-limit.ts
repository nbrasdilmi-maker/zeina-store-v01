/**
 * 🔒 Rate Limit — يعمل داخل السيرفر فقط (Redis)
 * - في الإنتاج: Redis (مشترك بين كل نسخ PM2) ⇒ حدّ حقيقي لا يضيع بإعادة التشغيل.
 * - في التطوير: بديل في الذاكرة إذا تعذّر الاتصال بـ Redis.
 */
import Redis from "ioredis";

type Bucket = { count: number; resetTime: number };

const memoryStore = new Map<string, Bucket>();

let redisClient: Redis | null = null;
let redisChecked = false;

function getRedis(): Redis | null {
  if (redisChecked) return redisClient;
  redisChecked = true;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  try {
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      connectTimeout: 2000,
    });
    client.on("error", () => {
      // نتجاهل الأخطاء بصمت: البديل في الذاكرة يكفي عند تعطل Redis
    });
    client.connect().catch(() => {
      redisClient = null;
    });
    redisClient = client;
  } catch {
    redisClient = null;
  }
  return redisClient;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

/**
 * فحص/تحديث حد الطلبات لمفتاح معيّن.
 * count = عدد الطلبات المسموح بها في النافذة الزمنية.
 */
export async function checkRateLimit(
  key: string,
  count: number = 10,
  windowSeconds: number = 60,
): Promise<RateLimitResult> {
  const redis = getRedis();

  // ---- المسار المفضّل: Redis ----
  if (redis) {
    try {
      const redisKey = `rl:${key}`;
      const results = await redis
        .multi()
        .incr(redisKey)
        .expire(redisKey, windowSeconds, "NX")
        .exec();

      const hits = Number(results?.[0]?.[1] ?? 1);
      const ttl = Number(results?.[1]?.[1] ?? windowSeconds);

      return {
        allowed: hits <= count,
        remaining: Math.max(0, count - hits),
        limit: count,
        retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch {
      // نتابع للبديل في الذاكرة
    }
  }

  // ---- البديل: الذاكرة (تطوير فقط) ----
  const now = Date.now();
  const bucket = memoryStore.get(key);
  if (!bucket || now > bucket.resetTime) {
    memoryStore.set(key, { count: 1, resetTime: now + windowSeconds * 1000 });
    return {
      allowed: true,
      remaining: count - 1,
      limit: count,
      retryAfterSeconds: windowSeconds,
    };
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= count,
    remaining: Math.max(0, count - bucket.count),
    limit: count,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetTime - now) / 1000)),
  };
}

/** مسح عدّاد معيّن (يُستخدم بعد نجاح تسجيل الدخول مثلاً) */
export async function clearRateLimit(key: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    try {
      await redis.del(`rl:${key}`);
      return;
    } catch {
      /* نتابع للذاكرة */
    }
  }
  memoryStore.delete(key);
}

/** عدّاد محاولات فاشلة (دخول/OTP) — قابل للمشاركة بين النسخ */
export async function recordFailedAttempt(
  key: string,
  maxAttempts: number = 5,
  windowSeconds: number = 900,
): Promise<{ count: number; locked: boolean; retryAfterSeconds: number }> {
  const redis = getRedis();
  if (redis) {
    try {
      const redisKey = `fail:${key}`;
      const results = await redis
        .multi()
        .incr(redisKey)
        .expire(redisKey, windowSeconds, "NX")
        .exec();
      const hits = Number(results?.[0]?.[1] ?? 1);
      const ttl = Number(results?.[1]?.[1] ?? windowSeconds);
      return {
        count: hits,
        locked: hits > maxAttempts,
        retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    } catch {
      /* نتابع للذاكرة */
    }
  }

  const now = Date.now();
  const bucket = memoryStore.get(`fail:${key}`);
  if (!bucket || now > bucket.resetTime) {
    memoryStore.set(`fail:${key}`, {
      count: 1,
      resetTime: now + windowSeconds * 1000,
    });
    return { count: 1, locked: false, retryAfterSeconds: windowSeconds };
  }
  bucket.count += 1;
  return {
    count: bucket.count,
    locked: bucket.count > maxAttempts,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetTime - now) / 1000)),
  };
}

/**
 * قراءة فقط لحالة المحاولات الفاشلة — لا تزيد العدّاد.
 * يُستخدم لمنع إدخال كلمة المرور أصلاً بعد تجاوز الحد (قفل 15 دقيقة).
 */
export async function getFailedAttemptState(
  key: string,
  maxAttempts = 5,
): Promise<{ count: number; locked: boolean; retryAfterSeconds: number }> {
  const redisKey = `fail:${key}`;
  const redis = getRedis();
  if (redis) {
    try {
      const results = await redis.multi().get(redisKey).ttl(redisKey).exec();
      const count = Number(results?.[0]?.[1] ?? 0);
      const ttl = Number(results?.[1]?.[1] ?? 0);
      return {
        count,
        locked: count > maxAttempts && ttl !== 0,
        retryAfterSeconds: ttl > 0 ? ttl : 0,
      };
    } catch {
      // نتابع للبديل في الذاكرة
    }
  }

  const bucket = memoryStore.get(redisKey);
  if (!bucket) return { count: 0, locked: false, retryAfterSeconds: 0 };
  const remainingMs = bucket.resetTime - Date.now();
  return {
    count: bucket.count,
    locked: bucket.count > maxAttempts && remainingMs > 0,
    retryAfterSeconds: Math.max(0, Math.ceil(remainingMs / 1000)),
  };
}

/** مسح عدّاد المحاولات الفاشلة بعد نجاح العملية */
export async function clearFailedAttempt(key: string): Promise<void> {
  await clearRateLimit(`fail:${key}`);
}
