"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Layers,
  Loader2,
  Megaphone,
  Package,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { fetchWithAuth } from "@/lib/api-client";
import styles from "./ads-manager.module.css";

export const TICKER_TARGET_TYPES = [
  "NONE",
  "PRODUCT",
  "CATEGORY",
  "AD",
  "URL",
] as const;

export type TickerTargetType = (typeof TICKER_TARGET_TYPES)[number];
export type TickerPickableType = Exclude<TickerTargetType, "NONE" | "URL">;

export function isTickerTargetType(
  value: string | null | undefined,
): value is TickerTargetType {
  return Boolean(
    value && (TICKER_TARGET_TYPES as readonly string[]).includes(value),
  );
}

interface TargetOption {
  id: string;
  label: string;
  meta?: string;
  image?: string | null;
  badge?: string;
}

interface RawProduct {
  id: string;
  name?: string | null;
  nameAr?: string | null;
  price?: number | null;
  mainImage?: string | null;
  isActive?: boolean;
  category?: { name?: string | null; nameAr?: string | null } | null;
}

interface RawCategory {
  id: string;
  name?: string | null;
  nameAr?: string | null;
  image?: string | null;
  parentId?: string | null;
  productCount?: number;
  children?: RawCategory[];
}

interface RawAdvertisement {
  id: string;
  title?: string | null;
  titleAr?: string | null;
  image?: string | null;
  slot?: number;
  isActive?: boolean;
  link?: string | null;
  productId?: string | null;
}

const TYPE_COPY: Record<
  TickerPickableType,
  {
    label: string;
    placeholder: string;
    loading: string;
    empty: string;
    error: string;
  }
> = {
  PRODUCT: {
    label: "المنتج المرتبط",
    placeholder: "ابحث عن منتج بالاسم…",
    loading: "جارٍ تحميل المنتجات…",
    empty: "لا توجد منتجات مطابقة. جرّب اسماً أقصر.",
    error: "تعذّر تحميل المنتجات.",
  },
  CATEGORY: {
    label: "القسم المرتبط",
    placeholder: "ابحث عن قسم بالاسم…",
    loading: "جارٍ تحميل الأقسام…",
    empty: "لا توجد أقسام مطابقة. جرّب اسماً أقصر.",
    error: "تعذّر تحميل الأقسام.",
  },
  AD: {
    label: "الإعلان المرتبط",
    placeholder: "ابحث عن إعلان بالعنوان…",
    loading: "جارٍ تحميل الإعلانات…",
    empty: "لا توجد إعلانات مطابقة. جرّب عنواناً أقصر.",
    error: "تعذّر تحميل الإعلانات.",
  },
};

/**
 * بعض البيانات القديمة تحمل أحرفاً تالفة بدل الاسم العربي.
 * نعرض الاسم اللاتيني كبديل بدل إظهار رموز غير مقروءة.
 */
function readableName(
  primary?: string | null,
  fallback?: string | null,
): string {
  const first = primary?.trim();
  if (first && !first.includes("\uFFFD")) return first;
  const second = fallback?.trim();
  if (second && !second.includes("\uFFFD")) return second;
  return first || second || "بدون اسم";
}

function TypeIcon({
  type,
  className,
}: {
  type: TickerPickableType;
  className?: string;
}) {
  if (type === "PRODUCT") {
    return <Package className={className} aria-hidden="true" />;
  }
  if (type === "CATEGORY") {
    return <Layers className={className} aria-hidden="true" />;
  }
  return <Megaphone className={className} aria-hidden="true" />;
}

async function loadProducts(): Promise<TargetOption[]> {
  let response = await fetchWithAuth("/api/products?all=true", {
    cache: "no-store",
  });
  // احتياط: بعض الأدوار الإدارية لا تملك صلاحية all=true.
  if (!response.ok) {
    response = await fetch("/api/products", { cache: "no-store" });
  }
  if (!response.ok) throw new Error("products");

  const data = await response.json();
  const rows: RawProduct[] = Array.isArray(data.products) ? data.products : [];

  return rows.map((product) => {
    const categoryName = product.category
      ? readableName(product.category.nameAr, product.category.name)
      : "";
    const meta = [
      categoryName,
      product.isActive === false ? "غير نشط" : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      id: product.id,
      label: readableName(product.nameAr, product.name),
      meta: meta || undefined,
      image: product.mainImage,
      badge:
        typeof product.price === "number"
          ? `${product.price.toLocaleString("en-US")} ر.ي`
          : undefined,
    };
  });
}

async function loadCategories(): Promise<TargetOption[]> {
  const response = await fetch("/api/categories", { cache: "no-store" });
  if (!response.ok) throw new Error("categories");

  const data = await response.json();
  const flat: RawCategory[] = Array.isArray(data.categories)
    ? data.categories
    : [];
  const tree: RawCategory[] =
    Array.isArray(data.tree) && data.tree.length > 0
      ? data.tree
      : flat
          .filter((category) => !category.parentId)
          .map((category) => ({
            ...category,
            children: flat.filter(
              (child) => child.parentId === category.id,
            ),
          }));

  const options: TargetOption[] = [];
  const walk = (nodes: RawCategory[], parentName?: string) => {
    for (const node of nodes) {
      const name = readableName(node.nameAr, node.name);
      options.push({
        id: node.id,
        label: name,
        meta: parentName ? `داخل ${parentName}` : "قسم رئيسي",
        image: node.image,
        badge:
          typeof node.productCount === "number"
            ? `${node.productCount} منتج`
            : undefined,
      });
      if (node.children?.length) walk(node.children, name);
    }
  };
  walk(tree);

  return options;
}

async function loadAdvertisements(): Promise<TargetOption[]> {
  let response = await fetchWithAuth("/api/advertisements?all=true", {
    cache: "no-store",
  });
  if (!response.ok) {
    response = await fetch("/api/advertisements", { cache: "no-store" });
  }
  if (!response.ok) throw new Error("advertisements");

  const data = await response.json();
  const rows: RawAdvertisement[] = Array.isArray(data.advertisements)
    ? data.advertisements
    : [];

  return rows.map((ad) => {
    const meta = [`خانة ${ad.slot ?? 1}`];
    if (ad.isActive === false) meta.push("غير نشط");
    if (ad.link?.trim()) meta.push("رابط خارجي");
    else if (ad.productId) meta.push("مرتبط بمنتج");
    else meta.push("يفتح صفحة المنتجات");

    return {
      id: ad.id,
      label: readableName(ad.titleAr, ad.title),
      meta: meta.join(" · "),
      image: ad.image,
    };
  });
}

/**
 * منتقي بحث لمصدر رابط الشريط.
 * يحفظ المعرّف فقط في targetId، ويجلب القائمة المطلوبة عند فتح النوع،
 * مع إمكانية إعادة المحاولة عند فشل الطلب.
 */
export function TickerTargetPicker({
  targetType,
  targetId,
  onChange,
}: {
  targetType: TickerPickableType;
  targetId: string;
  onChange: (id: string) => void;
}) {
  const copy = TYPE_COPY[targetType];
  const labelId = `ticker-target-label-${targetType.toLowerCase()}`;
  const listId = `ticker-target-list-${targetType.toLowerCase()}`;
  const searchId = `ticker-target-search-${targetType.toLowerCase()}`;

  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<TargetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [browsing, setBrowsing] = useState(!targetId);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    const loader =
      targetType === "PRODUCT"
        ? loadProducts
        : targetType === "CATEGORY"
          ? loadCategories
          : loadAdvertisements;

    loader()
      .then((next) => {
        if (!active) return;
        setOptions(next);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetType, reloadToken]);

  const selectedOption = useMemo(
    () => options.find((option) => option.id === targetId),
    [options, targetId],
  );

  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = query
      ? options.filter((option) =>
          `${option.label} ${option.meta ?? ""}`
            .toLowerCase()
            .includes(query),
        )
      : [...options];

    if (targetId) {
      list.sort(
        (first, second) =>
          Number(second.id === targetId) - Number(first.id === targetId),
      );
    }

    return list.slice(0, 40);
  }, [options, search, targetId]);

  const hasMore = options.length > 40 && !search.trim();

  const clearSelection = () => {
    onChange("");
    setSearch("");
    setBrowsing(true);
  };

  const retry = () => {
    setOptions([]);
    setFailed(false);
    setLoading(true);
    setReloadToken((value) => value + 1);
  };

  const resultLabel = loading
    ? copy.loading
    : failed
      ? copy.error
      : filteredOptions.length === 0
        ? "لا توجد نتائج مطابقة"
        : `${filteredOptions.length} نتيجة${hasMore ? " — ابحث لتضييق النتائج" : ""}`;

  const selectedLabel = selectedOption
    ? selectedOption.label
    : loading
      ? "جارٍ التحقق من العنصر المحدد…"
      : failed
        ? "تعذّر التحقق من العنصر المحدد"
        : "العنصر المحدد غير متوفر";

  const selectedMeta = selectedOption
    ? selectedOption.meta
    : loading
      ? "لحظات…"
      : failed
        ? "أعد المحاولة من زر التغيير"
        : "لم يعد موجوداً — اختر عنصراً آخر";

  return (
    <div className={`${styles.field} ${styles.fieldWide}`}>
      <span className={styles.label} id={labelId}>
        {copy.label}
      </span>

      {targetId ? (
        <div className={`${styles.selectedRow} ${styles.pickerSelectedRow}`}>
          <span className={styles.pickerThumb}>
            {selectedOption?.image ? (
              <OptimizedImage
                src={selectedOption.image}
                alt={selectedOption.label}
                width={36}
                height={36}
                sizes="36px"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className={styles.pickerFallback}>
                <TypeIcon type={targetType} className="h-4 w-4" />
              </span>
            )}
          </span>
          <span className={styles.pickerName} title={selectedOption?.label}>
            {selectedLabel}
            {selectedMeta ? (
              <span className={styles.pickerMeta}>{selectedMeta}</span>
            ) : null}
          </span>
          <div className={styles.selectedActions}>
            <button
              type="button"
              className={styles.pickerChangeBtn}
              onClick={() => setBrowsing((value) => !value)}
              aria-expanded={browsing}
              aria-controls={listId}
            >
              {browsing ? "إخفاء" : "تغيير"}
            </button>
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
              onClick={clearSelection}
              aria-label="إزالة الربط"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {!targetId || browsing ? (
        <>
          <div
            className={styles.searchWrap}
            style={{ width: "100%", marginTop: targetId ? "0.6rem" : 0 }}
          >
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              id={searchId}
              className={styles.searchInput}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={copy.placeholder}
              aria-label={copy.placeholder}
              autoComplete="off"
            />
          </div>

          <p className={styles.hint} aria-live="polite">
            {resultLabel}
          </p>

          <div
            id={listId}
            className={styles.pickerList}
            role="group"
            aria-labelledby={labelId}
          >
            {loading ? (
              <div className={styles.pickerEmpty} role="status">
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                {copy.loading}
              </div>
            ) : failed ? (
              <div className={styles.pickerEmpty} role="alert">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                {copy.error}
                <Button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={retry}
                >
                  <RefreshCw
                    className="ml-2 h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  إعادة المحاولة
                </Button>
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className={styles.pickerEmpty} role="status">
                <Search className="h-4 w-4" aria-hidden="true" />
                {copy.empty}
                <span className={styles.hint}>
                  جرّب كلمة أقصر أو تحقق من الإملاء.
                </span>
              </div>
            ) : (
              filteredOptions.map((option) => {
                const active = option.id === targetId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`${styles.pickerRow} ${
                      active ? styles.pickerRowActive : ""
                    }`}
                    onClick={() => {
                      onChange(option.id);
                      setBrowsing(false);
                      setSearch("");
                    }}
                    aria-pressed={active}
                    title={option.label}
                  >
                    <span className={styles.pickerThumb}>
                      {option.image ? (
                        <OptimizedImage
                          src={option.image}
                          alt={option.label}
                          width={36}
                          height={36}
                          sizes="36px"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className={styles.pickerFallback}>
                          <TypeIcon
                            type={targetType}
                            className="h-4 w-4"
                          />
                        </span>
                      )}
                    </span>
                    <span className={styles.pickerName}>
                      {option.label}
                      {option.meta ? (
                        <span className={styles.pickerMeta}>
                          {option.meta}
                        </span>
                      ) : null}
                    </span>
                    {option.badge ? (
                      <span className={styles.pickerPrice}>
                        {option.badge}
                      </span>
                    ) : null}
                    <span
                      className={`${styles.pickerMark} ${
                        active ? styles.pickerMarkOn : ""
                      }`}
                      aria-hidden="true"
                    >
                      {active ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </>
      ) : null}

      {targetId &&
      !loading &&
      !failed &&
      !selectedOption ? (
        <p className={styles.pickerWarning} role="status">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          العنصر المرتبط لم يعد موجوداً. اختر عنصراً آخر أو أزل الربط.
        </p>
      ) : null}
    </div>
  );
}
