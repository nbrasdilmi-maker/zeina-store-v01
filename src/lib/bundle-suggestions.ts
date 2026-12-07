/**
 * زينة ستور — محرك اقتراحات العروض الجماعية للمنتجات الراكدة (بلا ذكاء اصطناعي)
 * ---------------------------------------------------------------------------
 * قواعد حتمية نقية (قابلة للاختبار دون قاعدة بيانات):
 * - الراكد: بلا أي بيع مُسلّم/مكتمل منذ `daysStagnant` يوم (أو نهائياً).
 * - الروتين: الراكد أساسياً + رفقاء من نفس شجرة فئته الأعلى مبيعاً.
 * - يُستبعد: غير النشط، بلا مخزون، والموجود أصلاً داخل عرض نشط.
 */

export interface SuggestionProduct {
  id: string;
  nameAr: string;
  price: number;
  stock: number;
  isActive: boolean;
  costPrice?: number | null;
  categoryId?: string | null;
  categoryNameAr?: string | null;
  createdAt: string | Date;
}

export interface ProductSales {
  soldQty: number;
  lastSaleAt: string | Date | null;
}

export interface BundleSuggestion {
  key: string;
  anchorId: string;
  companionIds: string[];
  productIds: string[];
  mainProductId: string;
  daysStagnant: number;
  neverSold: boolean;
  stockValue: number | null;
  totalOriginalPrice: number;
  suggestedTitleAr: string;
  suggestedDiscountPercent: number;
  reasons: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toTime(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function buildBundleSuggestions(input: {
  products: SuggestionProduct[];
  salesByProductId:
    | Map<string, ProductSales>
    | Record<string, ProductSales>;
  activeBundleProductIds: Iterable<string>;
  descendantIdsByCategoryId?: Record<string, string[]>;
  daysStagnant?: number;
  routineSize?: number;
  limit?: number;
  now?: Date;
}): BundleSuggestion[] {
  const now = input.now ?? new Date();
  const daysStagnant = Math.min(
    365,
    Math.max(7, Math.floor(input.daysStagnant ?? 90)),
  );
  const routineSize = Math.min(
    6,
    Math.max(2, Math.floor(input.routineSize ?? 4)),
  );
  const limit = Math.min(24, Math.max(1, Math.floor(input.limit ?? 12)));
  const threshold = now.getTime() - daysStagnant * DAY_MS;

  const salesOf = (id: string): ProductSales =>
    input.salesByProductId instanceof Map
      ? (input.salesByProductId.get(id) ?? { soldQty: 0, lastSaleAt: null })
      : (input.salesByProductId[id] ?? { soldQty: 0, lastSaleAt: null });

  const inActiveBundle = new Set(input.activeBundleProductIds);
  const byId = new Map(input.products.map((p) => [p.id, p]));

  const isSellable = (p: SuggestionProduct) => p.isActive && p.stock > 0;

  interface Candidate {
    product: SuggestionProduct;
    days: number;
    neverSold: boolean;
    stockValue: number | null;
  }

  const candidates: Candidate[] = [];
  for (const product of input.products) {
    if (!isSellable(product) || inActiveBundle.has(product.id)) continue;
    const sales = salesOf(product.id);
    const lastSaleTime = sales.lastSaleAt ? toTime(sales.lastSaleAt) : null;
    const isStagnant =
      sales.soldQty <= 0 || lastSaleTime === null || lastSaleTime < threshold;
    if (!isStagnant) continue;
    const since = lastSaleTime ?? toTime(product.createdAt);
    candidates.push({
      product,
      days: Math.max(0, Math.floor((now.getTime() - since) / DAY_MS)),
      neverSold: sales.soldQty <= 0,
      stockValue:
        product.costPrice != null ? product.stock * product.costPrice : null,
    });
  }

  // الأقدم ركوداً ثم الأعلى قيمة مخزون أولاً — أولوية مالية واضحة للإدارة.
  candidates.sort((a, b) => {
    if (b.days !== a.days) return b.days - a.days;
    return (b.stockValue ?? -1) - (a.stockValue ?? -1);
  });

  const suggestions: BundleSuggestion[] = [];
  for (const candidate of candidates) {
    if (suggestions.length >= limit) break;
    const anchor = candidate.product;
    if (!anchor.categoryId) continue;

    const subtree =
      input.descendantIdsByCategoryId?.[anchor.categoryId] ??
      [anchor.categoryId];
    const subtreeSet = new Set(subtree);

    const companions = input.products
      .filter(
        (p) =>
          p.id !== anchor.id &&
          isSellable(p) &&
          !inActiveBundle.has(p.id) &&
          p.categoryId != null &&
          subtreeSet.has(p.categoryId) &&
          salesOf(p.id).soldQty > 0,
      )
      .sort((a, b) => {
        const bySales = salesOf(b.id).soldQty - salesOf(a.id).soldQty;
        if (bySales !== 0) return bySales;
        return toTime(b.createdAt) - toTime(a.createdAt);
      })
      .slice(0, routineSize - 1);

    if (companions.length === 0) continue;

    const productIds = [anchor.id, ...companions.map((p) => p.id)];
    const categoryLabel = anchor.categoryNameAr?.trim();
    suggestions.push({
      key: `${anchor.id}:${companions.map((p) => p.id).sort().join(",")}`,
      anchorId: anchor.id,
      companionIds: companions.map((p) => p.id),
      productIds,
      mainProductId: anchor.id,
      daysStagnant: candidate.days,
      neverSold: candidate.neverSold,
      stockValue: candidate.stockValue,
      totalOriginalPrice: productIds.reduce(
        (sum, id) => sum + (byId.get(id)?.price ?? 0),
        0,
      ),
      suggestedTitleAr: categoryLabel
        ? `روتين ${categoryLabel} الكامل`
        : "روتين كامل مختار",
      suggestedDiscountPercent: 10,
      reasons: [
        candidate.neverSold ? "never-sold" : "stagnant",
        "same-category-best-sellers",
      ],
    });
  }

  return suggestions;
}
