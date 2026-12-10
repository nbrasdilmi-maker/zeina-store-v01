/**
 * محرك البحث اللحظي الضبابي — زينة ستور (نسخة «المسودة» فقط).
 *
 * بحث محلي كامل داخل المتصفح:
 * 1) تطبيع عربي (تشكيل، همزات، ألف/يةاء/هاء، تطويل).
 * 2) مطابقة ضبابية (Levenshtein) لتسامح الأخطاء الإملائية البسيطة.
 * 3) ترتيب ذكي: الأسماء أولاً ثم الفئات ثم الوصف.
 * 4) بحث في أسماء المنتجات + أسماء الفئات (الأب والابن) + الوصف + SKU.
 *
 * لا يعتمد على أي نظام خلفي آخر، ويمكن إعادة استخدامه في أي مكوّن.
 */

/* ============================ الأنواع ============================ */

export interface RawCategory {
  id: string;
  nameAr: string;
  name: string;
  slug: string;
  image?: string | null;
  parentId?: string | null;
  productCount?: number;
  children?: RawCategory[];
  /** بعض نقاط ال API تُرجع العدّاد داخل _count مباشرة. */
  _count?: { products?: number };
}

export interface RawProduct {
  id: string;
  slug?: string | null; // ZS-23
  nameAr?: string | null;
  name?: string | null;
  price: number;
  originalPrice?: number | null;
  mainImage?: string | null;
  descriptionAr?: string | null;
  description?: string | null;
  sku?: string | null;
  inStock?: boolean;
  isFeatured?: boolean;
  category?: {
    id?: string;
    nameAr?: string | null;
    name?: string | null;
    slug?: string | null;
    parentId?: string | null;
  } | null;
}

export interface IndexedProduct {
  id: string;
  slug: string | null; // ZS-23
  nameAr: string;
  name: string;
  price: number;
  originalPrice: number | null;
  mainImage: string;
  categoryName: string;
  categorySlug: string;
  categoryParentSlug: string;
  inStock: boolean;
  isFeatured: boolean;
  n: { nameAr: string; name: string; cat: string; sku: string; desc: string };
}

export interface IndexedCategory {
  id: string;
  nameAr: string;
  name: string;
  slug: string;
  parentId: string | null;
  image: string | null;
  productCount: number;
  n: { nameAr: string; name: string; slug: string };
}

export interface SearchIndex {
  products: IndexedProduct[];
  categories: IndexedCategory[];
}

export interface ProductHit {
  kind: "product";
  score: number;
  item: IndexedProduct;
}

export interface CategoryHit {
  kind: "category";
  score: number;
  item: IndexedCategory;
}

export interface SearchResults {
  products: ProductHit[];
  categories: CategoryHit[];
}

export interface SearchOptions {
  productLimit?: number;
  categoryLimit?: number;
}

/* ============================ التطبيع العربي ============================ */

/**
 * تطبيع نص عربي/إنجليزي للمقارنة:
 * - إزالة التشكيل والتطويل.
 * - توحيد الألف (أ إ آ ٱ ← ا)، الياء (ى ← ي)، التاء المربوطة (ة ← ه).
 * - توحيد الهمزات (ؤ ← و، ئ ← ي).
 * - إزالة علامات الترقيم وتحويل متعدد المسافات إلى مسافة واحدة.
 */
export function normalizeArabic(input: string): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0626/g, "\u064A")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ============================ المسافة الضبابية ============================ */

/** Levenshtein مع سقف أقصى للمسافة (يرفض مبكراً عند تجاوز السقف). */
function levenshtein(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev: number[] = new Array(n + 1);
  let curr: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ac = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ac === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

/**
 * درجة مطابقة كلمة البحث (q) مع كلمة من النص (t) من 0 إلى 1:
 * - تطابق تام = 1
 * - بداية الكلمة = .92
 * - ضمن الكلمة = .78
 * - جمع/مفرد معكوس (q تبدأ بـ t) = .72
 * - ضبابي = .66 -.08 × المسافة (حسب طول الكلمة)
 */
function tokenScore(q: string, t: string): number {
  if (!q || !t) return 0;
  if (t === q) return 1;
  if (t.startsWith(q)) return 0.92;
  if (t.includes(q)) return 0.78;
  if (q.length >= 3 && t.length >= 3 && q.startsWith(t)) return 0.72;
  const maxDist = q.length >= 7 ? 2 : q.length >= 3 ? 1 : 0;
  if (maxDist > 0) {
    const d = levenshtein(q, t, maxDist);
    if (d <= maxDist) return 0.66 - d * 0.08;
  }
  return 0;
}

/** أفضل درجة لكل كلمة بحث داخل حقل نصي مطبَّع (مفصولة بالمسافات). */
function fieldBest(q: string, field: string): number {
  if (!field) return 0;
  let best = 0;
  const words = field.split(" ");
  for (const w of words) {
    const s = tokenScore(q, w);
    if (s > best) best = s;
    if (best === 1) break;
  }
  return best;
}

/* ============================ بناء الفهرس ============================ */

function flattenCategories(list: RawCategory[]): RawCategory[] {
  const out: RawCategory[] = [];
  const seen = new Set<string>();
  const walk = (items: RawCategory[]) => {
    for (const c of items) {
      // القائمة القادمة من الـ API قد تكون مسطّحة وتحمل children متداخلة،
      // فنتجنب تكرار نفس الفئة (مفاتيح React + عدّادات مكرّرة).
      if (!seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
      if (c.children?.length) walk(c.children);
    }
  };
  walk(list);
  return out;
}

/** يبني فهرس البحث مرة واحدة من بيانات المنتجات والفئات الخام. */
export function buildIndex(
  rawProducts: RawProduct[],
  rawCategories: RawCategory[],
): SearchIndex {
  const flat = flattenCategories(rawCategories);
  const byId = new Map<string, RawCategory>();
  for (const c of flat) byId.set(c.id, c);

  // القائمة flat تحمل children جاهزة لكل عنصر، لذا نجمع من الشجرة نفسها:
  // الفئة الأب = منتجاتها المباشرة + مجموع أبنائها.
  const countWithChildren = (cat: RawCategory): number => {
    const own = cat.productCount ?? cat._count?.products ?? 0;
    if (!cat.children?.length) return own;
    return own + cat.children.reduce((sum, child) => sum + countWithChildren(child), 0);
  };

  const categories: IndexedCategory[] = flat.map((c) => ({
    id: c.id,
    nameAr: c.nameAr,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId ?? null,
    image: c.image ?? null,
    productCount: countWithChildren(c),
    n: {
      nameAr: normalizeArabic(c.nameAr),
      name: normalizeArabic(c.name),
      slug: normalizeArabic(c.slug),
    },
  }));

  const products: IndexedProduct[] = (rawProducts ?? []).map((p) => {
    const cat = p.category ?? null;
    const parent = cat?.parentId ? byId.get(cat.parentId) ?? null : null;
    const categoryName = [cat?.nameAr, parent?.nameAr].filter(Boolean).join(" ");
    return {
      id: p.id,
      slug: p.slug ?? null,
      nameAr: p.nameAr ?? p.name ?? "",
      name: p.name ?? p.nameAr ?? "",
      price: p.price,
      originalPrice: p.originalPrice ?? null,
      mainImage: p.mainImage ?? "",
      categoryName: cat?.nameAr ?? "",
      categorySlug: cat?.slug ?? "",
      categoryParentSlug: parent?.slug ?? "",
      inStock: p.inStock ?? true,
      isFeatured: p.isFeatured ?? false,
      n: {
        nameAr: normalizeArabic(p.nameAr ?? ""),
        name: normalizeArabic(p.name ?? ""),
        cat: normalizeArabic(categoryName),
        sku: normalizeArabic(p.sku ?? ""),
        desc: normalizeArabic(
          [p.descriptionAr ?? "", p.description ?? ""].join(" "),
        ),
      },
    };
  });

  return { products, categories };
}

/* ============================ الترتيب ============================ */

function scoreProduct(qTokens: string[], p: IndexedProduct): number {
  let sum = 0;
  for (const q of qTokens) {
    let best = 0;
    best = Math.max(best, 10 * fieldBest(q, p.n.nameAr));
    best = Math.max(best, 8 * fieldBest(q, p.n.name));
    best = Math.max(best, 7 * fieldBest(q, p.n.cat));
    best = Math.max(best, 6 * fieldBest(q, p.n.sku));
    if (q.length >= 3) {
      best = Math.max(best, 4 * fieldBest(q, p.n.desc));
    }
    if (best <= 0) return 0; // كل كلمات الاستعلام يجب أن تُطابَق (AND)
    sum += best;
  }
  let score = sum / qTokens.length;
  if (p.isFeatured) score += 0.6;
  if (!p.inStock) score -= 0.4;
  return score;
}

/** وضع احتياطي (OR) عند عدم وجود تطابق كامل — يُعاقَب بـ .8 للترتيب. */
function scoreProductLoose(qTokens: string[], p: IndexedProduct): number {
  let sum = 0;
  let matched = 0;
  for (const q of qTokens) {
    let best = 0;
    best = Math.max(best, 10 * fieldBest(q, p.n.nameAr));
    best = Math.max(best, 8 * fieldBest(q, p.n.name));
    best = Math.max(best, 7 * fieldBest(q, p.n.cat));
    best = Math.max(best, 6 * fieldBest(q, p.n.sku));
    if (q.length >= 3) best = Math.max(best, 4 * fieldBest(q, p.n.desc));
    if (best > 0) {
      matched += 1;
      sum += best;
    }
  }
  if (matched === 0) return 0;
  return (sum / qTokens.length) * 0.8;
}

function scoreCategory(qTokens: string[], c: IndexedCategory): number {
  let sum = 0;
  for (const q of qTokens) {
    let best = 0;
    best = Math.max(best, 10 * fieldBest(q, c.n.nameAr));
    best = Math.max(best, 8 * fieldBest(q, c.n.name));
    best = Math.max(best, 6 * fieldBest(q, c.n.slug));
    if (best <= 0) return 0;
    sum += best;
  }
  return sum / qTokens.length;
}

function scoreCategoryLoose(qTokens: string[], c: IndexedCategory): number {
  let sum = 0;
  let matched = 0;
  for (const q of qTokens) {
    let best = 0;
    best = Math.max(best, 10 * fieldBest(q, c.n.nameAr));
    best = Math.max(best, 8 * fieldBest(q, c.n.name));
    best = Math.max(best, 6 * fieldBest(q, c.n.slug));
    if (best > 0) {
      matched += 1;
      sum += best;
    }
  }
  if (matched === 0) return 0;
  return (sum / qTokens.length) * 0.8;
}

/**
 * تنفيذ البحث:
 * - أقل من حرفين بعد التطبيع ⇒ بلا نتائج (الواجهة تتحكم بالحد الأدنى).
 * - أولاً: منطق AND كامل ⇒ ثم وضع OR احتياطي ضبابي.
 */
export function searchIndex(
  index: SearchIndex,
  query: string,
  options: SearchOptions = {},
): SearchResults {
  const productLimit = options.productLimit ?? 8;
  const categoryLimit = options.categoryLimit ?? 4;

  const normalized = normalizeArabic(query);
  const qTokens = normalized.split(" ").filter(Boolean);
  if (normalized.length < 2 || qTokens.length === 0) {
    return { products: [], categories: [] };
  }

  // المنتجات — AND ثم OR
  let productHits: ProductHit[] = [];
  for (const p of index.products) {
    const s = scoreProduct(qTokens, p);
    if (s > 0) productHits.push({ kind: "product", score: s, item: p });
  }
  if (productHits.length === 0) {
    for (const p of index.products) {
      const s = scoreProductLoose(qTokens, p);
      if (s > 0) productHits.push({ kind: "product", score: s, item: p });
    }
  }
  productHits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.isFeatured !== b.item.isFeatured) return a.item.isFeatured ? -1 : 1;
    return a.item.nameAr.localeCompare(b.item.nameAr, "ar");
  });
  productHits = productHits.slice(0, productLimit);

  // الفئات — AND ثم OR
  let categoryHits: CategoryHit[] = [];
  for (const c of index.categories) {
    const s = scoreCategory(qTokens, c);
    if (s > 0) categoryHits.push({ kind: "category", score: s, item: c });
  }
  if (categoryHits.length === 0) {
    for (const c of index.categories) {
      const s = scoreCategoryLoose(qTokens, c);
      if (s > 0) categoryHits.push({ kind: "category", score: s, item: c });
    }
  }
  categoryHits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.nameAr.localeCompare(b.item.nameAr, "ar");
  });
  categoryHits = categoryHits.slice(0, categoryLimit);

  return { products: productHits, categories: categoryHits };
}

/**
 * كلمات التمييز (إبراز) من نص الاستعلام الخام:
 * خام + مطبَّع، بطول 2 على الأقل لتفادي إبراز حرفي وحديدين.
 */
export function highlightTokens(rawQuery: string): string[] {
  const raw = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((t) => t.length >= 2);
  const norm = normalizeArabic(rawQuery)
    .split(" ")
    .filter((t) => t.length >= 2);
  return Array.from(new Set([...raw, ...norm]));
}
