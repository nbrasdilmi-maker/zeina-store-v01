import { db } from "@/lib/db";
import { isAdVisible } from "@/lib/ad-visibility";
import HomeClient, { type HomeInitialData } from "./home-client";

/**
 * C1: صفحة خادم رفيعة للرئيسية — البيانات الأولى (منتجات/أقسام/بنرات/إعلانات/
 * ماركات/وصل حديثاً) من DB مع ISR، والمكوّن العميل الحالي يبقى كما هو للتفاعل.
 * عند أي فشل في DB نمرّر undefined فيجلب العميل بنفسه كما كان سابقاً.
 */
export const revalidate = 300;

type CategoryRow = {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image: string | null;
  parentId: string | null;
  _count: { products: number };
};
type CategoryNode = Omit<CategoryRow, "_count" | "image"> & {
  image?: string;
  productCount: number;
  _count: { products: number };
  children: CategoryNode[];
};

function buildTree(rows: CategoryRow[]): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      name: row.name,
      nameAr: row.nameAr,
      slug: row.slug,
      image: row.image ?? undefined,
      parentId: row.parentId,
      _count: row._count,
      productCount: row._count.products,
      children: [],
    });
  }
  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const aggregate = (node: CategoryNode): number => {
    const childTotal = node.children.reduce((sum, child) => sum + aggregate(child), 0);
    node.productCount = node._count.products + childTotal;
    return node.productCount;
  };
  roots.forEach(aggregate);
  return roots;
}

const productSelect = {
  id: true,
  name: true,
  nameAr: true,
  description: true,
  descriptionAr: true,
  price: true,
  originalPrice: true,
  mainImage: true,
  stock: true,
  inStock: true,
  isFeatured: true,
  categoryId: true,
  category: {
    select: { id: true, name: true, nameAr: true, slug: true, parentId: true },
  },
} as const;

type ProductRow = {
  id: string;
  name: string;
  nameAr: string;
  description: string | null;
  descriptionAr: string | null;
  price: number;
  originalPrice: number | null;
  mainImage: string;
  stock: number;
  inStock: boolean;
  isFeatured: boolean;
  categoryId: string | null;
  category: { id: string; name: string; nameAr: string; slug: string; parentId: string | null } | null;
};

function mapProduct(p: ProductRow) {
  return {
    id: p.id,
    name: p.name,
    nameAr: p.nameAr,
    description: p.description ?? undefined,
    descriptionAr: p.descriptionAr ?? undefined,
    price: p.price,
    originalPrice: p.originalPrice ?? undefined,
    mainImage: p.mainImage,
    stock: p.stock,
    inStock: p.inStock,
    isFeatured: p.isFeatured,
    categoryId: p.categoryId ?? undefined,
    category: p.category ?? undefined,
  };
}

const NEW_ARRIVALS_KEY = "storefront:new-arrivals";
const DEFAULT_NEW_ARRIVALS = {
  enabled: true,
  titleAr: "وصل حديثاً",
  subtitleAr: "أحدث القطع التي وصلت إلى زينة — اختيارات جديدة تصل تباعاً.",
  count: 8,
  mode: "latest" as const,
  productIds: [] as string[],
};

export default async function HomePage() {
  let initial: HomeInitialData | undefined;

  try {
    const [productRows, categoryRows, bannerRows, adRows, brandRows, setting] =
      await Promise.all([
        db.product.findMany({
          where: { isActive: true },
          select: productSelect,
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        db.category.findMany({
          select: {
            id: true,
            name: true,
            nameAr: true,
            slug: true,
            image: true,
            parentId: true,
            _count: { select: { products: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
        db.heroBanner.findMany({
          where: { isActive: true },
          orderBy: { order: "asc" },
          include: {
            images: {
              where: { mark: { not: null } },
              orderBy: [{ mark: "asc" }, { createdAt: "asc" }],
            },
          },
        }),
        db.advertisement.findMany({
          orderBy: [{ slot: "asc" }, { createdAt: "desc" }],
        }),
        db.brand.findMany({
          include: { _count: { select: { products: true } } },
          orderBy: { createdAt: "asc" },
        }),
        db.setting.findUnique({
          where: { key: NEW_ARRIVALS_KEY },
          select: { value: true },
        }),
      ]);

    // وصل حديثاً: نفس منطق نقطة new-arrivals (إعداد + وضع يدوي/أحدث).
    let config: {
      enabled: boolean;
      titleAr: string;
      subtitleAr: string;
      count: number;
      mode: "latest" | "manual";
      productIds: string[];
    } = { ...DEFAULT_NEW_ARRIVALS, productIds: [] };
    try {
      const parsed = setting?.value ? JSON.parse(setting.value) : null;
      if (parsed && typeof parsed === "object") config = { ...config, ...parsed };
    } catch {
      /* إعداد غير صالح ⇒ الافتراضي، كما في نقطة API */
    }

    let newArrivalRows: ProductRow[] = [];
    if (config.enabled) {
      if (config.mode === "manual") {
        const ids = [...new Set(config.productIds)].slice(0, config.count);
        if (ids.length > 0) {
          const rows = await db.product.findMany({
            where: { isActive: true, id: { in: ids } },
            select: productSelect,
          });
          const order = new Map(ids.map((id, index) => [id, index]));
          rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
          newArrivalRows = rows;
        }
      } else {
        newArrivalRows = await db.product.findMany({
          where: { isActive: true },
          select: productSelect,
          orderBy: { createdAt: "desc" },
          take: config.count,
        });
      }
    }

    initial = {
      products: productRows.map(mapProduct),
      categories: buildTree(categoryRows),
      heroBanners: bannerRows,
      promoAds: adRows.filter((ad) => isAdVisible(ad)),
      brands: brandRows.map((b) => ({
        id: b.id,
        name: b.name,
        nameAr: b.nameAr,
        slug: b.slug,
        logo: b.logo,
        productCount: b._count.products,
      })),
      newArrivals: {
        config: config as HomeInitialData["newArrivals"] extends { config: infer C } ? C : never,
        products: newArrivalRows.map(mapProduct),
      },
    };
  } catch {
    initial = undefined;
  }

  return <HomeClient {...initial} />;
}
