import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

/** مفتاح الإعداد في جدول settings — يخزّن JSON فقط، بلا تغيير في المخطط. */
const SETTING_KEY = "storefront:new-arrivals";
const MAX_PRODUCTS = 12;

const configSchema = z.object({
  enabled: z.boolean(),
  titleAr: z.string().trim().min(1).max(80),
  subtitleAr: z.string().trim().max(200),
  count: z.coerce.number().int().min(4).max(MAX_PRODUCTS),
  mode: z.enum(["latest", "manual"]),
  productIds: z.array(z.string().trim().min(1)).max(MAX_PRODUCTS),
});

export type NewArrivalsConfig = z.infer<typeof configSchema>;

const DEFAULT_CONFIG: NewArrivalsConfig = {
  enabled: true,
  titleAr: "وصل حديثاً",
  subtitleAr: "أحدث القطع التي وصلت إلى زينة — اختيارات جديدة تصل تباعاً.",
  count: 8,
  mode: "latest",
  productIds: [],
};

function readConfig(value?: string | null): NewArrivalsConfig {
  if (!value) return { ...DEFAULT_CONFIG };
  try {
    const parsed = configSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/**
 * حقول آمنة للعرض العام فقط — نستبعد سعر التكلفة وبيانات التاجر/المندوبة
 * حتى لا تتسرّب بيانات داخلية عبر واجهة المتجر.
 */
const productSelect = {
  id: true,
  name: true,
  nameAr: true,
  description: true,
  descriptionAr: true,
  price: true,
  originalPrice: true,
  images: true,
  mainImage: true,
  stock: true,
  sku: true,
  isActive: true,
  isFeatured: true,
  colors: true,
  sizes: true,
  videoUrl: true,
  featuresAr: true,
  usageAr: true,
  ingredientsAr: true,
  inStock: true,
  estimatedDays: true,
  categoryId: true,
  brandId: true,
  createdAt: true,
  updatedAt: true,
  category: {
    select: {
      id: true,
      name: true,
      nameAr: true,
      slug: true,
      parentId: true,
    },
  },
  brand: {
    select: {
      id: true,
      name: true,
      nameAr: true,
      slug: true,
      logo: true,
    },
  },
} as const;

/**
 * GET عام: يعيد إعداد القسم + المنتجات الجاهزة للعرض.
 * المنتجات تُجلب من الخادم حتى يبقى الترتيب والاختيار اليدوي موحّداً بين
 * الواجهة ولوحة التحكم، ولا نعتمد على ترتيب قائمة المنتجات في الصفحة.
 */
export async function GET() {
  try {
    const data = await cachedJson("storefront:new-arrivals", 60, async () => {
      const setting = await db.setting.findUnique({
        where: { key: SETTING_KEY },
        select: { value: true },
      });
      const config = readConfig(setting?.value);

      if (!config.enabled) {
        return { config, products: [] };
      }

      if (config.mode === "manual") {
        const ids = [...new Set(config.productIds)].slice(0, config.count);
        if (ids.length === 0) {
          return { config, products: [] };
        }

        const rows = await db.product.findMany({
          where: { isActive: true, id: { in: ids } },
          select: productSelect,
        });
        const order = new Map(ids.map((id, index) => [id, index]));
        rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        return { config, products: rows };
      }

      const products = await db.product.findMany({
        where: { isActive: true },
        select: productSelect,
        orderBy: { createdAt: "desc" },
        take: config.count,
      });

      return { config, products };
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error("Get new arrivals error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب قسم وصل حديثاً" },
      { status: 500 },
    );
  }
}

/** PUT إداري: يحفظ الإعداد ويبثّ store:updated ليظهر التغيير فوراً. */
export async function PUT(request: NextRequest) {
  try {
    const guard = await requirePermission(request, "manageAds");
    if (!guard.ok) return guard.response;

    const parsed = configSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات قسم وصل حديثاً غير صالحة" },
        { status: 400 },
      );
    }

    const body = parsed.data;
    const uniqueIds = [...new Set(body.productIds)].slice(0, body.count);

    // لا نحفظ معرّفات منتجات محذوفة أو غير منشورة.
    let productIds = uniqueIds;
    if (body.mode === "manual" && uniqueIds.length > 0) {
      const existing = await db.product.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      const allowed = new Set(existing.map((product) => product.id));
      productIds = uniqueIds.filter((id) => allowed.has(id));
    }

    const config: NewArrivalsConfig = { ...body, productIds };

    await db.setting.upsert({
      where: { key: SETTING_KEY },
      create: { key: SETTING_KEY, value: JSON.stringify(config) },
      update: { value: JSON.stringify(config) },
    });

    await logAudit({
      actorId: guard.user.id,
      actorName: guard.user.name,
      action: AUDIT_ACTIONS.NEW_ARRIVALS_UPDATED,
      targetType: "StorefrontSection",
      targetId: SETTING_KEY,
      metadata: {
        enabled: config.enabled,
        mode: config.mode,
        count: config.count,
        productCount: config.productIds.length,
      },
    });

    void broadcastStoreUpdate({ type: "all" });

    return NextResponse.json({ success: true, config });
  } catch (error) {
    console.error("Update new arrivals error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حفظ قسم وصل حديثاً" },
      { status: 500 },
    );
  }
}
