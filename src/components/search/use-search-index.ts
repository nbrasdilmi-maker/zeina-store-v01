"use client";

import { useEffect, useState } from "react";
import {
  normalizeArabic,
  type IndexedCategory,
  type IndexedProduct,
} from "@/lib/search-engine";

/* M4: البحث صار خادمياً (?q= على /api/search-index) — الجوال لا يبني فهرساً كاملاً.
   اقتراحات الفئات عند الفراغ تأتي من /api/categories المخبّأة خادمياً. */

type Status = "idle" | "loading" | "ready" | "error";

interface ServerProduct {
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
  inStock?: boolean | null;
  isFeatured?: boolean | null;
  category?: {
    id?: string;
    nameAr?: string | null;
    name?: string | null;
    slug?: string | null;
    parentId?: string | null;
  } | null;
}

interface ServerCategory {
  id: string;
  nameAr: string;
  name: string;
  slug: string;
  image?: string | null;
  parentId?: string | null;
  productCount?: number;
  _count?: { products?: number };
  children?: ServerCategory[];
}

function toIndexedProduct(p: ServerProduct): IndexedProduct {
  const nameAr = p.nameAr ?? "";
  const name = p.name ?? "";
  return {
    id: p.id,
    slug: p.slug ?? null,
    nameAr,
    name,
    price: p.price,
    originalPrice: p.originalPrice ?? null,
    mainImage: p.mainImage ?? "",
    categoryName: p.category?.nameAr ?? "",
    categorySlug: p.category?.slug ?? "",
    categoryParentSlug: "",
    inStock: p.inStock ?? true,
    isFeatured: p.isFeatured ?? false,
    n: {
      nameAr: normalizeArabic(nameAr),
      name: normalizeArabic(name),
      cat: normalizeArabic(p.category?.nameAr ?? ""),
      sku: normalizeArabic(p.sku ?? ""),
      desc: normalizeArabic(`${p.descriptionAr ?? ""} ${p.description ?? ""}`),
    },
  };
}

function toIndexedCategory(c: ServerCategory): IndexedCategory {
  return {
    id: c.id,
    nameAr: c.nameAr,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId ?? null,
    image: c.image ?? null,
    productCount: c.productCount ?? c._count?.products ?? 0,
    n: {
      nameAr: normalizeArabic(c.nameAr),
      name: normalizeArabic(c.name),
      slug: normalizeArabic(c.slug),
    },
  };
}

function flattenCategories(list: ServerCategory[]): ServerCategory[] {
  return list.flatMap((c) => [c, ...flattenCategories(c.children ?? [])]);
}

/* كاش الاقتراحات على مستوى الوحدة (60 ثانية) — كائنات خفيفة فقط. */
let suggestionsCache: { items: IndexedCategory[]; at: number } | null = null;
const SUGGESTIONS_TTL_MS = 60_000;

export function useSearchIndex(active: boolean, query: string) {
  const [products, setProducts] = useState<IndexedProduct[]>([]);
  const [categories, setCategories] = useState<IndexedCategory[]>([]);
  const [suggestions, setSuggestions] = useState<IndexedCategory[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [version, setVersion] = useState(0);

  const reload = () => {
    suggestionsCache = null;
    setVersion((v) => v + 1);
  };

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const q = query.trim();
    const ready = normalizeArabic(q).length >= 2;

    (async () => {
      try {
        if (!ready) {
          setStatus("idle");
          setProducts([]);
          setCategories([]);
          if (suggestionsCache && Date.now() - suggestionsCache.at < SUGGESTIONS_TTL_MS) {
            setSuggestions(suggestionsCache.items);
            return;
          }
          const res = await fetch("/api/categories", { cache: "no-store" });
          const data = res.ok ? await res.json().catch(() => ({})) : {};
          if (cancelled) return;
          const flat: ServerCategory[] = data.tree?.length
            ? flattenCategories(data.tree)
            : (data.categories ?? []);
          const top = flat
            .map(toIndexedCategory)
            .sort((a, b) => b.productCount - a.productCount)
            .slice(0, 5);
          suggestionsCache = { items: top, at: Date.now() };
          setSuggestions(top);
          return;
        }

        setStatus("loading");
        const res = await fetch(
          `/api/search-index?q=${encodeURIComponent(q)}`,
          { cache: "no-store" },
        );
        const data = res.ok
          ? await res.json().catch(() => ({ products: [], categories: [] }))
          : { products: [], categories: [] };
        if (cancelled) return;
        setProducts((data.products ?? []).map(toIndexedProduct));
        setCategories((data.categories ?? []).map(toIndexedCategory));
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, query, version]);

  return { products, categories, suggestions, status, reload };
}
