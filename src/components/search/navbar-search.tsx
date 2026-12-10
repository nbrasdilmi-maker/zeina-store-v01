"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import {
  Search,
  X,
  ArrowLeft,
  Tag,
  PackageSearch,
  SearchX,
} from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { useSearchIndex } from "./use-search-index";
import {
  highlightTokens,
  normalizeArabic,
  type IndexedCategory,
  type IndexedProduct,
} from "@/lib/search-engine";
import styles from "./navbar-search.module.css";

const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

type FlatItem =
  | { kind: "category"; item: IndexedCategory }
  | { kind: "product"; item: IndexedProduct };

/** إبراز الكلمات المطابقة في النص (يطابق بعد التطبيع العربي). */
function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  if (!text) return null;
  if (tokens.length === 0) return <>{text}</>;
  const words = text.split(/(\s+)/);
  return (
    <>
      {words.map((word, i) => {
        const normalized = normalizeArabic(word);
        const hit =
          normalized.length >= 2 &&
          tokens.some(
            (t) =>
              normalized.includes(t) ||
              (t.length >= 3 && normalized.length >= 3 && t.includes(normalized)),
          );
        if (!hit) return <span key={i}>{word}</span>;
        return (
          <mark key={i} className={styles.mark}>
            {word}
          </mark>
        );
      })}
    </>
  );
}

interface NavbarSearchProps {
  /** ص زر المحفّز (يمرَّر إليه صنف أيقونة الشريط). */
  triggerClassName?: string;
  /** نص اختياري يظهر داخل زر المحفّز. */
  label?: string;
}

/**
 * بحث لحظي احترافي (نسخة «المسودة» فقط):
 * - يفتح لوحة بحث بزر واحد (جوال وسطح مكتب).
 * - تأخير 250ms + حد أدنى حرفين بدون الحاجة لـ Enter.
 * - نتائج فئات + منتجات مع إبراز المطابقة.
 * - تنقل بالكيبورد (↑ ↓ Enter Esc) وتنبيهات ARIA كاملة.
 */
export function NavbarSearch({ triggerClassName, label }: NavbarSearchProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    products: serverProducts,
    categories: serverCategories,
    suggestions: serverSuggestions,
    status,
  } = useSearchIndex(open, debounced);

  /* تأخير البحث (Debounce) */
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const ready = normalizeArabic(debounced).length >= MIN_CHARS;

  // M4: النتائج من الخادم جاهزة ومصفاة — نأخذ الحدود نفسها للعرض.
  const results = useMemo(() => {
    if (!ready) return null;
    return {
      products: serverProducts
        .slice(0, 8)
        .map((item) => ({ kind: "product" as const, score: 0, item })),
      categories: serverCategories
        .slice(0, 4)
        .map((item) => ({ kind: "category" as const, score: 0, item })),
    };
  }, [serverProducts, serverCategories, ready]);

  const items = useMemo<FlatItem[]>(() => {
    if (!results) return [];
    return [
      ...results.categories.map(
        (c): FlatItem => ({ kind: "category", item: c.item }),
      ),
      ...results.products.map(
        (p): FlatItem => ({ kind: "product", item: p.item }),
      ),
    ];
  }, [results]);

  const tokens = useMemo(
    () => (ready ? highlightTokens(debounced) : []),
    [ready, debounced],
  );

  /* إعادة ضبط المؤشر عند تغيّر النتائج */
  useEffect(() => {
    setActive(0);
  }, [items]);

  /* إدارة اللوحة: تركيز تلقائي، قفل التمرير، Esc، إغلاق عند تغيّر المسار */
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setDebounced("");
  }, []);

  const go = useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [close, router],
  );

  const activate = useCallback(
    (index_: number) => {
      const entry = items[index_];
      if (!entry) {
        if (ready) go(`/products?q=${encodeURIComponent(debounced.trim())}`);
        return;
      }
      if (entry.kind === "category") {
        go(`/products?category=${encodeURIComponent(entry.item.slug)}`);
      } else {
        go(`/products/${entry.item.slug || entry.item.id}`);
      }
    },
    [items, ready, go, debounced],
  );

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      activate(active);
    }
  };

  const loading = open && status === "loading";
  const showEmptyHint = !ready && !loading;
  const showNoResults = ready && !loading && items.length === 0 && status !== "error";

  /* اللوحة تُعرض عبر portal خارج الشريط (لأن الشريط overflow:hidden) */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /* اقتراحات الفئات (حالة فارغة / لا نتائج) */
  const suggestions = serverSuggestions;

  return (
    <>
      <button
        type="button"
        className={triggerClassName ?? styles.trigger}
        aria-label="بحث في المتجر"
        onClick={() => setOpen(true)}
      >
        <Search size={17} strokeWidth={1.8} aria-hidden="true" />
        {label ? <span className={styles.triggerLabel}>{label}</span> : null}
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            className={styles.backdrop}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) close();
            }}
            role="presentation"
          >
          <div
            className={styles.panel}
            role="dialog"
            aria-modal="true"
            aria-label="البحث في المتجر"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={styles.inputRow}>
              <Search className={styles.inputIcon} size={18} aria-hidden="true" />
              <input
                ref={inputRef}
                className={styles.input}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="ابحث عن منتج، فئة، أو وصف…"
                aria-label="ابحث في المتجر"
                aria-autocomplete="list"
                aria-expanded={items.length > 0}
                aria-controls="search-results-list"
                aria-activedescendant={
                  items.length > 0 ? `search-option-${active}` : undefined
                }
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className={styles.clearBtn}
                  aria-label="مسح البحث"
                  onClick={() => {
                    setQuery("");
                    setDebounced("");
                    inputRef.current?.focus();
                  }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className={styles.closeBtn}
                aria-label="إغلاق البحث"
                onClick={close}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div
              className={styles.results}
              id="search-results-list"
              role="listbox"
              aria-label="نتائج البحث"
              aria-busy={loading}
            >
              {loading && (
                <div className={styles.skeletonWrap} aria-hidden="true">
                  {[0, 1, 2, 3].map((row) => (
                    <div key={row} className={styles.skeletonRow}>
                      <div className={`${styles.shimmer} ${styles.skeletonThumb}`} />
                      <div className={styles.skeletonLines}>
                        <div className={`${styles.shimmer} ${styles.skeletonLine}`} />
                        <div
                          className={`${styles.shimmer} ${styles.skeletonLine} ${styles.skeletonLineShort}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!loading && showEmptyHint && (
                <div className={styles.empty}>
                  <PackageSearch size={26} strokeWidth={1.6} aria-hidden="true" />
                  <p className={styles.emptyTitle}>ابحث في زينة ستور</p>
                  <p className={styles.emptyHint}>
                    اكتب حرفين على الأقل — الأسماء والفئات والوصف ورقم المنتج معاً.
                  </p>
                  {suggestions.length > 0 && (
                    <div className={styles.chips}>
                      {suggestions.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          className={styles.chip}
                          onClick={() =>
                            go(`/products?category=${encodeURIComponent(cat.slug)}`)
                          }
                        >
                          <Tag size={12} aria-hidden="true" />
                          {cat.nameAr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!loading && showNoResults && (
                <div className={styles.empty}>
                  <SearchX size={26} strokeWidth={1.6} aria-hidden="true" />
                  <p className={styles.emptyTitle}>
                    لا توجد نتائج لـ «{debounced.trim()}»
                  </p>
                  <p className={styles.emptyHint}>
                    جرّب كلمة أقصر أو تصفّح الفئات:
                  </p>
                  {suggestions.length > 0 && (
                    <div className={styles.chips}>
                      {suggestions.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          className={styles.chip}
                          onClick={() =>
                            go(`/products?category=${encodeURIComponent(cat.slug)}`)
                          }
                        >
                          <Tag size={12} aria-hidden="true" />
                          {cat.nameAr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!loading && items.length > 0 && (
                <ul className={styles.list}>
                  {results?.categories.length ? (
                    <li className={styles.groupLabel}>الفئات</li>
                  ) : null}
                  {items.map((entry, i) => {
                    const beforeProducts =
                      entry.kind === "product" &&
                      items[i - 1]?.kind === "category";
                    const isActive = i === active;
                    if (entry.kind === "category") {
                      return (
                        <li
                          key={`c-${entry.item.id}`}
                          id={`search-option-${i}`}
                          role="option"
                          aria-selected={isActive}
                          className={`${styles.row} ${isActive ? styles.rowActive : ""}`}
                          onMouseEnter={() => setActive(i)}
                          onClick={() => activate(i)}
                        >
                          <span className={styles.catIcon} aria-hidden="true">
                            <Tag size={15} strokeWidth={1.8} />
                          </span>
                          <span className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              <Highlight text={entry.item.nameAr} tokens={tokens} />
                            </span>
                            <span className={styles.rowSub}>
                              فئة · {entry.item.productCount} منتج
                            </span>
                          </span>
                          <ArrowLeft className={styles.rowArrow} size={15} aria-hidden="true" />
                        </li>
                      );
                    }
                    return (
                      <li key={`p-${entry.item.id}`}>
                        {beforeProducts && (
                          <div className={styles.groupLabel}>المنتجات</div>
                        )}
                        <div
                          id={`search-option-${i}`}
                          role="option"
                          aria-selected={isActive}
                          className={`${styles.row} ${isActive ? styles.rowActive : ""}`}
                          onMouseEnter={() => setActive(i)}
                          onClick={() => activate(i)}
                        >
                          <span className={styles.thumb}>
                            {entry.item.mainImage ? (
                              <OptimizedImage
                                src={entry.item.mainImage}
                                alt={entry.item.nameAr}
                                width={88}
                                height={88}
                                sizes="44px"
                                className={styles.thumbImg}
                              />
                            ) : (
                              <PackageSearch size={18} aria-hidden="true" />
                            )}
                          </span>
                          <span className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              <Highlight
                                text={entry.item.nameAr || entry.item.name}
                                tokens={tokens}
                              />
                            </span>
                            <span className={styles.rowSub}>
                              {entry.item.categoryName}
                              {!entry.item.inStock && (
                                <span className={styles.outStock}> · نفد المخزون</span>
                              )}
                            </span>
                          </span>
                          <span className={styles.price}>
                            {entry.item.price.toLocaleString("en-US")} ر.ي
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {ready && items.length > 0 && (
              <div className={styles.foot}>
                <span className={styles.hint}>↑ ↓ للتنقل · Enter للفتح</span>
                <button
                  type="button"
                  className={styles.viewAll}
                  onClick={() =>
                    go(`/products?q=${encodeURIComponent(debounced.trim())}`)
                  }
                >
                  عرض كل النتائج
                  <ArrowLeft size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          </div>,
          document.body,
        )}
    </>
  );
}
