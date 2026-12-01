"use client";

import { useEffect, useState } from "react";
import { Boxes, ExternalLink, Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { fetchWithAuth } from "@/lib/api-client";
import styles from "./inventory-tab.module.css";

interface InventoryItem {
  id: string;
  nameAr: string;
  sku: string | null;
  price: number;
  costPrice: number | null;
  stock: number;
  isActive: boolean;
  mainImage: string;
  sold: number;
  returned: number;
  stockValue: number | null;
}

export function InventoryTab() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("active");

  useEffect(() => {
    const params = new URLSearchParams({ active });
    if (query) params.set("q", query);

    let ok = true;
    fetchWithAuth(`/api/admin/accounting/inventory?${params.toString()}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (!ok) return;
        if (!response.ok) throw new Error("load failed");
        const data = await response.json().catch(() => ({}));
        setItems(Array.isArray(data.items) ? data.items : []);
        setError("");
      })
      .catch(() => {
        if (ok) setError("تعذّر تحميل المخزون. أعد المحاولة.");
      })
      .finally(() => {
        if (ok) setLoading(false);
      });

    return () => {
      ok = false;
    };
  }, [query, active]);

  const stockTotal = items.reduce((sum, item) => sum + item.stock, 0);
  const valueTotal = items.reduce((sum, item) => sum + (item.stockValue || 0), 0);
  const money = (value: number) => `${value.toLocaleString("ar-YE")} ر.ي`;

  return (
    <section className={styles.panel} dir="rtl" aria-labelledby="inventory-title">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title} id="inventory-title">مخزون المنتجات</h2>
          <p className={styles.hint}>
            كل منتج منشور في المتجر يظهر هنا تلقائياً. الكميات تتغير عند الشراء وتُعاد عند استرداد المرتجع.
          </p>
        </div>
        <div className={styles.summary}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>المنتجات</span>
            <strong className={styles.summaryValue}>{items.length}</strong>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>إجمالي الوحدات</span>
            <strong className={`${styles.summaryValue} ${styles.mono}`}>{stockTotal}</strong>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>قيمة المخزون بالتكلفة</span>
            <strong className={`${styles.summaryValue} ${styles.mono}`}>{money(valueTotal)}</strong>
          </div>
        </div>
      </header>

      <div className={styles.filters}>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="inventory-search">بحث</Label>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              id="inventory-search"
              className={styles.input}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="اسم المنتج أو SKU"
            />
          </div>
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="inventory-active">الحالة</Label>
          <select
            id="inventory-active"
            className={styles.input}
            value={active}
            onChange={(event) => setActive(event.target.value)}
          >
            <option value="active">المنتجات المنشورة</option>
            <option value="all">كل المنتجات</option>
          </select>
        </div>
      </div>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          جارٍ تحميل المخزون…
        </div>
      ) : items.length === 0 ? (
        <div className={styles.empty} role="status">
          <Boxes aria-hidden="true" />
          لا توجد منتجات مطابقة حالياً.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <div className={styles.tableHead} aria-hidden="true">
            <span>المنتج</span>
            <span>السعر</span>
            <span>التكلفة</span>
            <span>المباع</span>
            <span>المُسترجع</span>
            <span>المخزون</span>
            <span>القيمة</span>
          </div>
          {items.map((item) => (
            <div key={item.id} className={styles.row}>
              <div className={styles.productCell}>
                <span className={styles.thumb}>
                  <OptimizedImage
                    src={item.mainImage}
                    alt={item.nameAr}
                    width={40}
                    height={40}
                    sizes="40px"
                    className={styles.thumbImage}
                  />
                </span>
                <div className={styles.productInfo}>
                  <a
                    href={`/products/${item.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.productLink}
                  >
                    {item.nameAr}
                    <ExternalLink className="mr-1 h-3 w-3" aria-hidden="true" />
                  </a>
                  <span className={styles.sku}>{item.sku || "—"}</span>
                </div>
              </div>
              <span className={styles.cell}>{money(item.price)}</span>
              <span className={styles.cell}>
                {item.costPrice == null ? "—" : money(item.costPrice)}
              </span>
              <span className={styles.cell}>{item.sold}</span>
              <span className={styles.cell}>{item.returned}</span>
              <span className={styles.cell}>
                <span className={`${styles.stockChip} ${item.stock <= 5 ? styles.stockLow : ""}`}>
                  {item.stock}
                </span>
              </span>
              <strong className={`${styles.cell} ${styles.mono}`}>
                {item.stockValue == null ? "—" : money(item.stockValue)}
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
