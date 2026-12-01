/**
 * زينة ستور — فحوص الصحة المشتركة
 * ---------------------------------------------------------------------------
 * تُستخدم فقط من مسارات الفحص:
 *   - /api/health        (عام — لا يعرض أي تفاصيل)
 *   - /api/admin/health  (محمي — يعرض مستويات عامة فقط)
 *
 * القواعد الأمنية:
 * - لا تُعرض أي قيمة من process.env، ولا مسارات فعلية، ولا رسائل خطأ حقيقية.
 * - أي فشل في القرص أو Redis يُترجم إلى مستوى عام (ok/high/critical) دون سبب.
 * - Redis يُفحص بعميل قصير العمر يُغلق دائماً في finally (لا اتصالات معلّقة).
 */
import { statfs } from "node:fs/promises";
import Redis from "ioredis";
import { db } from "@/lib/db";

export type ServiceLevel = "up" | "down" | "not_configured";
export type DiskLevel = "ok" | "high" | "critical";

/** قاعدة البيانات — فحس للقراءة فقط ولا يكتب أي شيء. */
export async function checkDatabase(): Promise<"up" | "down"> {
  try {
    await db.$queryRaw`SELECT 1`;
    return "up";
  } catch {
    return "down";
  }
}

/**
 * Redis — اتصال قصير بمهلة صارمة ثم إغلاق.
 * غياب REDIS_URL حالة طبيعية في بعض البيئات ⇒ "not_configured" لا "down".
 */
export async function checkRedis(): Promise<ServiceLevel> {
  const url = process.env.REDIS_URL;
  if (!url) return "not_configured";

  let client: Redis | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    client = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
      retryStrategy: () => null,
    });
    // صمت متعمّد: أي خطأ يُترجم إلى "down" ولا يُطبع في السجلات.
    client.on("error", () => {});

    const pong = await Promise.race([
      (async () => {
        await client!.connect();
        return client!.ping();
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("redis-timeout")), 1500);
      }),
    ]);

    return pong === "PONG" ? "up" : "down";
  } catch {
    return "down";
  } finally {
    if (timer) clearTimeout(timer);
    try {
      client?.disconnect();
    } catch {
      // الإغلاق أفشل من عدمه لا يؤثر على نتيجة الفحص.
    }
  }
}

/** مساحة القرص — تُترجم إلى مستوى عام فقط (لا أرقام ولا مسار فعلي). */
export async function checkDisk(): Promise<DiskLevel> {
  try {
    const root = process.env.MEDIA_ROOT || process.cwd();
    const stats = await statfs(root);
    const freePercent = stats.blocks > 0 ? (stats.bavail / stats.blocks) * 100 : 100;

    if (freePercent < 5) return "critical";
    if (freePercent < 15) return "high";
    return "ok";
  } catch {
    // Fail-Open: تعذّر قياس المساحة لا يعني أن المتجر ممتلئ.
    return "ok";
  }
}
