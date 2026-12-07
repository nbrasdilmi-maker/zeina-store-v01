"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { fetchWithAuth } from "@/lib/api-client";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import styles from "./ads-manager.module.css";

interface AdminProduct {
  id: string;
  name: string;
  nameAr: string;
  price: number;
  mainImage: string;
  isActive?: boolean;
  category?: { nameAr?: string | null } | null;
}

interface NewArrivalsConfig {
  enabled: boolean;
  titleAr: string;
  subtitleAr: string;
  count: number;
  mode: "latest" | "manual";
  productIds: string[];
}

const COUNT_OPTIONS = [4, 6, 8, 10, 12];

/**
 * تبويب «وصل حديثاً» — يتحكم بقسم مستقل في الصفحة الرئيسية.
 * يحفظ الإعداد في /api/storefront/new-arrivals ويبثّ store:updated،
 * لذلك يظهر أي تغيير في واجهة المتجر فوراً دون إعادة تحميل.
 */
export function NewArrivalsPanel() {
  const [config, setConfig] = useState<NewArrivalsConfig | null>(null);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);

  const loadConfig = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetchWithAuth("/api/storefront/new-arrivals", {
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        if (data.config) {
          setConfig(data.config);
          dirtyRef.current = false;
          setDirty(false);
        }
      }
    } catch {
      if (!silent) {
        toast.error("خطأ", "تعذّر جلب إعدادات قسم وصل حديثاً");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      let response = await fetchWithAuth("/api/products?all=true", {
        cache: "no-store",
      });
      // احتياط: بعض الأدوار الإدارية لا تملك صلاحية all=true.
      if (!response.ok) {
        response = await fetch("/api/products", { cache: "no-store" });
      }
      if (response.ok) {
        const data = await response.json();
        setProducts(
          (data.products || []).filter(
            (product: AdminProduct) => product.isActive !== false,
          ),
        );
      }
    } catch {
      // قائمة المنتجات للاختيار فقط — لا نعطّل بقية التبويب عند فشلها.
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(async () => {
      await Promise.all([loadConfig(), loadProducts()]);
    });
  }, [loadConfig, loadProducts]);

  // تحديث لحظي عند تغيير أي شيء في المتجر — دون دهس تعديلات غير محفوظة.
  useEffect(() => {
    const unsubscribe = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      () => {
        void loadProducts();
        if (!dirtyRef.current) void loadConfig(true);
      },
    );
    return unsubscribe;
  }, [loadConfig, loadProducts]);

  const update = (patch: Partial<NewArrivalsConfig>) => {
    dirtyRef.current = true;
    setDirty(true);
    setConfig((previous) => (previous ? { ...previous, ...patch } : previous));
  };

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );

  const selectedProducts = useMemo(
    () =>
      (config?.productIds || [])
        .map((id) => productById.get(id))
        .filter((product): product is AdminProduct => Boolean(product)),
    [config?.productIds, productById],
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = query
      ? products.filter((product) =>
          `${product.nameAr} ${product.name}`.toLowerCase().includes(query),
        )
      : products;
    return list.slice(0, 60);
  }, [products, search]);

  const toggleProduct = (id: string) => {
    if (!config) return;
    if (config.productIds.includes(id)) {
      update({ productIds: config.productIds.filter((item) => item !== id) });
      return;
    }
    if (config.productIds.length >= config.count) {
      toast.error(
        "الحد الأقصى",
        `يمكنك اختيار ${config.count} منتجات كحد أقصى حسب عدد المنتجات المعروضة`,
      );
      return;
    }
    update({ productIds: [...config.productIds, id] });
  };

  const moveProduct = (index: number, direction: -1 | 1) => {
    if (!config) return;
    const target = index + direction;
    if (target < 0 || target >= config.productIds.length) return;
    const next = [...config.productIds];
    [next[index], next[target]] = [next[target], next[index]];
    update({ productIds: next });
  };

  const save = async () => {
    if (!config) return;
    if (!config.titleAr.trim()) {
      toast.error("عنوان مطلوب", "اكتب عنواناً واضحاً للقسم");
      return;
    }
    if (config.mode === "manual" && config.productIds.length === 0) {
      toast.error(
        "لا توجد منتجات",
        "اختر منتجاً واحداً على الأقل، أو استخدم وضع أحدث المنتجات تلقائياً",
      );
      return;
    }

    setSaving(true);
    try {
      const response = await fetchWithAuth("/api/storefront/new-arrivals", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ أثناء الحفظ");
        return;
      }
      if (data.config) setConfig(data.config);
      dirtyRef.current = false;
      setDirty(false);
      toast.success(
        "تم",
        "تم تحديث قسم وصل حديثاً — سيظهر التغيير في المتجر فوراً",
      );
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config) {
    return <div className={styles.empty}>جارٍ تحميل قسم وصل حديثاً…</div>;
  }

  if (!config) {
    return (
      <div className={styles.empty}>
        تعذّر تحميل الإعدادات.
        <Button
          type="button"
          className={styles.ghostBtn}
          style={{ marginInlineStart: "0.75rem" }}
          onClick={() => void loadConfig()}
        >
          إعادة المحاولة
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          <Sparkles
            className="ml-2 inline h-4 w-4 text-[var(--z-accent-strong)]"
            aria-hidden="true"
          />
          وصل حديثاً
          <span className={styles.panelCount}>
            {config.enabled ? "ظاهر" : "مخفي"}
          </span>
        </div>
        <div className={styles.actions} style={{ marginTop: 0 }}>
          <Button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void save()}
            disabled={saving || !dirty}
          >
            {saving ? (
              <Loader2 className="ml-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="ml-2 h-4 w-4" aria-hidden="true" />
            )}
            حفظ التغييرات
          </Button>
        </div>
      </div>

      <p className={styles.hint}>
        قسم مستقل يظهر أسفل الماركات في الصفحة الرئيسية. يعرض أحدث المنتجات
        تلقائياً، أو اختياراً يدوياً مرتّباً من إدارة المتجر. الحفظ يصل للزوار
        لحظياً.
      </p>

      <div className={styles.newArrivalsStatus}>
        <div>
          <p className={styles.label}>ظهور القسم في الصفحة الرئيسية</p>
          <p className={styles.hint}>
            عند الإيقاف يختفي القسم من المتجر مع بقاء إعداداته محفوظة.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label="تفعيل أو إيقاف قسم وصل حديثاً"
          className={`${styles.switch} ${config.enabled ? styles.switchOn : ""}`}
          onClick={() => update({ enabled: !config.enabled })}
        >
          <span className={styles.switchTrack} aria-hidden="true">
            <span className={styles.switchKnob} />
          </span>
        </button>
      </div>

      <div className={styles.formGrid} style={{ marginTop: "1rem" }}>
        <div className={`${styles.field} ${styles.fieldWide}`}>
          <Label className={styles.label} htmlFor="new-arrivals-title">
            عنوان القسم
          </Label>
          <Input
            id="new-arrivals-title"
            className={styles.input}
            value={config.titleAr}
            maxLength={80}
            onChange={(event) => update({ titleAr: event.target.value })}
          />
        </div>
        <div className={`${styles.field} ${styles.fieldWide}`}>
          <Label className={styles.label} htmlFor="new-arrivals-subtitle">
            الوصف المختصر
          </Label>
          <textarea
            id="new-arrivals-subtitle"
            className={styles.textarea}
            value={config.subtitleAr}
            maxLength={200}
            onChange={(event) => update({ subtitleAr: event.target.value })}
          />
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="new-arrivals-count">
            عدد المنتجات المعروضة
          </Label>
          <select
            id="new-arrivals-count"
            className={styles.select}
            value={config.count}
            onChange={(event) => {
              const count = Number(event.target.value);
              update({
                count,
                productIds: config.productIds.slice(0, count),
              });
            }}
          >
            {COUNT_OPTIONS.map((count) => (
              <option key={count} value={count}>
                {count} منتجات
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="new-arrivals-mode">
            طريقة الاختيار
          </Label>
          <select
            id="new-arrivals-mode"
            className={styles.select}
            value={config.mode}
            onChange={(event) =>
              update({ mode: event.target.value as NewArrivalsConfig["mode"] })
            }
          >
            <option value="latest">أحدث المنتجات تلقائياً</option>
            <option value="manual">اختيار يدوي وترتيب</option>
          </select>
        </div>
      </div>

      {config.mode === "manual" && (
        <div className={styles.picker}>
          <div className={styles.panelHeader} style={{ marginBottom: "0.4rem" }}>
            <div className={styles.panelTitle}>
              المنتجات المختارة
              <span className={styles.panelCount}>
                {config.productIds.length}/{config.count}
              </span>
            </div>
            <span className={styles.hint}>
              رتّبها بالأسهم — ترتيب القائمة هو ترتيب الظهور في المتجر.
            </span>
          </div>

          {selectedProducts.length === 0 ? (
            <div className={styles.empty} style={{ padding: "1rem" }}>
              لم تختر منتجات بعد. ابحث أدناه وأضف ما تريد عرضه.
            </div>
          ) : (
            <div className={styles.selectedList}>
              {selectedProducts.map((product, index) => (
                <div key={product.id} className={styles.selectedRow}>
                  <span className={styles.orderBadge}>{index + 1}</span>
                  <span className={styles.pickerThumb}>
                    <OptimizedImage
                      src={product.mainImage}
                      alt={product.nameAr}
                      width={36}
                      height={36}
                      sizes="36px"
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <span className={styles.pickerName}>{product.nameAr}</span>
                  <div className={styles.selectedActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => moveProduct(index, -1)}
                      disabled={index === 0}
                      aria-label={`تقديم ${product.nameAr}`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => moveProduct(index, 1)}
                      disabled={index === selectedProducts.length - 1}
                      aria-label={`تأخير ${product.nameAr}`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                      onClick={() => toggleProduct(product.id)}
                      aria-label={`إزالة ${product.nameAr}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className={styles.field} style={{ marginTop: "0.9rem" }}>
            <Label className={styles.label} htmlFor="new-arrivals-product-search">
              إضافة منتج
            </Label>
            <div className={styles.searchWrap} style={{ width: "100%" }}>
              <Search className={styles.searchIcon} aria-hidden="true" />
              <Input
                id="new-arrivals-product-search"
                className={styles.searchInput}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث عن منتج بالاسم…"
                aria-label="البحث عن منتج لإضافته"
              />
            </div>
          </div>

          <div className={styles.pickerList}>
            {filteredProducts.length === 0 ? (
              <div className={styles.empty}>لا توجد منتجات مطابقة.</div>
            ) : (
              filteredProducts.map((product) => {
                const selected = config.productIds.includes(product.id);
                return (
                  <button
                    key={product.id}
                    type="button"
                    className={`${styles.pickerRow} ${
                      selected ? styles.pickerRowActive : ""
                    }`}
                    onClick={() => toggleProduct(product.id)}
                    aria-pressed={selected}
                  >
                    <span className={styles.pickerThumb}>
                      <OptimizedImage
                        src={product.mainImage}
                        alt={product.nameAr}
                        width={36}
                        height={36}
                        sizes="36px"
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className={styles.pickerName}>
                      {product.nameAr}
                      {product.category?.nameAr ? (
                        <span className={styles.pickerMeta}>
                          {product.category.nameAr}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.pickerPrice}>
                      {product.price.toLocaleString("en-US")} ر.ي
                    </span>
                    <span
                      className={`${styles.pickerMark} ${
                        selected ? styles.pickerMarkOn : ""
                      }`}
                      aria-hidden="true"
                    >
                      {selected ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      <div className={styles.panelFooter}>
        <span className={styles.hint} aria-live="polite">
          {dirty
            ? "لديك تغييرات غير محفوظة — احفظها لتظهر في المتجر."
            : "كل التغييرات محفوظة وتظهر في المتجر."}
        </span>
        <Button
          type="button"
          className={styles.primaryBtn}
          onClick={() => void save()}
          disabled={saving || !dirty}
        >
          {saving ? (
            <Loader2 className="ml-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="ml-2 h-4 w-4" aria-hidden="true" />
          )}
          حفظ التغييرات
        </Button>
      </div>
    </div>
  );
}
