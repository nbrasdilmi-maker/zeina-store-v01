"use client";

import { useCallback, useEffect, useState } from "react";
import { buildIndex, type SearchIndex } from "@/lib/search-engine";

/* فهرس البحث يُبنى مرة واحدة ويُخزَّن على مستوى الوحدة (Cache) لمدة دقيقة. */
let indexCache: { index: SearchIndex; at: number } | null = null;
const TTL_MS = 60_000;

type Status = "idle" | "loading" | "ready" | "error";

/**
 * يجلب المنتجات والفئات (قراءة فقط من نقاط API العامة القائمة)
 * ويبني فهرس البحث الضبابي محلياً — بدون أي تعديل على الخلفية.
 * يعمل فقط حين تكون اللوحة مفتوحة (active).
 */
export function useSearchIndex(active: boolean) {
  const [index, setIndex] = useState<SearchIndex | null>(
    indexCache && Date.now() - indexCache.at < TTL_MS ? indexCache.index : null,
  );
  const [status, setStatus] = useState<Status>(indexCache ? "ready" : "idle");
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => {
    indexCache = null;
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!active) return;
    if (indexCache && Date.now() - indexCache.at < TTL_MS) {
      setIndex(indexCache.index);
      setStatus("ready");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    (async () => {
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          fetch("/api/products", { cache: "no-store" }),
          fetch("/api/categories", { cache: "no-store" }),
        ]);
        const productsData = productsRes.ok
          ? await productsRes.json().catch(() => ({ products: [] }))
          : { products: [] };
        const categoriesData = categoriesRes.ok
          ? await categoriesRes.json().catch(() => ({ categories: [] }))
          : { categories: [] };
        if (cancelled) return;
        const built = buildIndex(
          productsData.products ?? [],
          categoriesData.categories ?? categoriesData.tree ?? [],
        );
        indexCache = { index: built, at: Date.now() };
        setIndex(built);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active, version]);

  return { index, status, reload };
}
