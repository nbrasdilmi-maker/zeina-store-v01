"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  ExternalLink,
  Loader2,
  PackageCheck,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { fetchWithAuth } from "@/lib/api-client";
import styles from "./delivered-orders-tab.module.css";

interface OrderItemRow {
  id: string;
  quantity: number;
  price: number;
  lineTotal: number;
  estimatedProfit: number | null;
  product: {
    id: string;
    nameAr: string;
    sku: string | null;
    stock: number;
    costPrice: number | null;
    mainImage: string;
  };
}

interface DeliveredOrder {
  id: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  deliveredAt: string | null;
  paymentMethod: string | null;
  paymentStatus: string | null;
  customer: { id: string; name: string; phone: string; email: string };
  invoiceNumber: string | null;
  items: OrderItemRow[];
}

const METHOD_LABEL: Record<string, string> = {
  cod: "عند التسليم",
  wallet: "محفظة/بنك",
  transfer: "حوالة",
};

export function DeliveredOrdersTab() {
  const [orders, setOrders] = useState<DeliveredOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [expanded, setExpanded] = useState("");
  const [downloadingId, setDownloadingId] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const lastDebouncedRef = useRef("");

  // تأخير قصير قبل البحث حتى لا يرسل كل حرف طلباً منفصلاً
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = query.trim();
      if (next !== lastDebouncedRef.current) {
        lastDebouncedRef.current = next;
        setSearching(true);
        setDebouncedQuery(next);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    let active = true;
    const controller = new AbortController();
    fetchWithAuth(`/api/admin/accounting/delivered-orders?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) throw new Error("load failed");
        const data = await response.json().catch(() => ({}));
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر تحميل الطلبات المسلَّمة. أعد المحاولة.");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setSearching(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedQuery, from, to]);

  async function downloadInvoice(order: DeliveredOrder) {
    if (downloadingId) return;
    setDownloadingId(order.id);
    setError("");
    try {
      const response = await fetchWithAuth(
        `/api/admin/accounting/invoices/${order.id}/pdf`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          typeof data.error === "string" && data.error
            ? data.error
            : "تعذّر تحميل الفاتورة. أعد المحاولة.",
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeCustomerName = order.customer.name
        .trim()
        .replace(/[\\/:*?"<>|]/g, "-")
        .replace(/\s+/g, " ")
        .trim();
      link.download = `فاتورة ${safeCustomerName || order.id.slice(-8)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تحميل الفاتورة. أعد المحاولة.");
    } finally {
      setDownloadingId("");
    }
  }

  const total = orders.reduce((sum, order) => sum + order.totalAmount, 0);

  return (
    <section className={styles.panel} dir="rtl" aria-labelledby="delivered-title">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title} id="delivered-title">الطلبات المسلَّمة</h2>
          <p className={styles.hint}>
            تظهر الطلبات المسلَّمة فقط، مرتبطة بالمنتجات والأسعار وقت البيع والمخزون الحالي.
          </p>
        </div>
        <div className={styles.summary}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>عدد الطلبات</span>
            <strong className={styles.summaryValue}>{orders.length}</strong>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>إجمالي المبالغ</span>
            <strong className={`${styles.summaryValue} ${styles.mono}`}>
              {total.toLocaleString("ar-YE")} ر.ي
            </strong>
          </div>
        </div>
      </header>

      <div className={styles.filters}>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="delivered-search">بحث</Label>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              id="delivered-search"
              className={styles.input}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="رقم الطلب، العميل، الهاتف"
            />
          </div>
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="delivered-from">من تاريخ التسليم</Label>
          <Input
            id="delivered-from"
            type="date"
            className={styles.input}
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setSearching(true);
            }}
          />
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="delivered-to">إلى تاريخ التسليم</Label>
          <Input
            id="delivered-to"
            type="date"
            className={styles.input}
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setSearching(true);
            }}
          />
        </div>
      </div>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      {searching && !loading ? (
        <p className={styles.hint} role="status">
          جارٍ البحث…
        </p>
      ) : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          جارٍ تحميل الطلبات…
        </div>
      ) : orders.length === 0 ? (
        <div className={styles.empty} role="status">
          <PackageCheck aria-hidden="true" />
          لا توجد طلبات مسلَّمة مطابقة حالياً.
        </div>
      ) : (
        <div className={styles.list}>
          {orders.map((order) => {
            const open = expanded === order.id;
            return (
              <article key={order.id} className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.orderMain}>
                    <h3 className={styles.orderId}>#{order.id.slice(-8)}</h3>
                    <p className={styles.orderMeta}>
                      {order.customer.name} · <span dir="ltr">{order.customer.phone || "—"}</span>
                      {" · "}
                      {new Date(order.deliveredAt || order.createdAt).toLocaleDateString("ar-YE")}
                    </p>
                    <div className={styles.badges}>
                      <span className={styles.badge}>
                        {METHOD_LABEL[order.paymentMethod || ""] || order.paymentMethod || "—"}
                      </span>
                      <span className={styles.badgeMuted}>{order.paymentStatus}</span>
                    </div>
                  </div>
                  <strong className={`${styles.amount} ${styles.mono}`}>
                    {order.totalAmount.toLocaleString("ar-YE")} ر.ي
                  </strong>
                  <div className={styles.cardActions}>
                    <Button
                      type="button"
                      className={styles.pdfBtn}
                      variant="outline"
                      onClick={() => void downloadInvoice(order)}
                      disabled={downloadingId === order.id}
                      aria-label={`تحميل فاتورة الطلب ${order.id.slice(-8)}`}
                    >
                      {downloadingId === order.id ? (
                        <Loader2 className="ml-1 h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="ml-1 h-4 w-4" aria-hidden="true" />
                      )}
                      فاتورة PDF
                    </Button>
                    <button
                      type="button"
                      className={styles.toggleBtn}
                      onClick={() => setExpanded(open ? "" : order.id)}
                      aria-expanded={open}
                      aria-controls={`delivered-items-${order.id}`}
                    >
                      <ChevronDown
                        className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}
                        aria-hidden="true"
                      />
                      {open ? "إخفاء" : "التفاصيل"}
                    </button>
                  </div>
                </div>

                {open ? (
                  <div className={styles.items} id={`delivered-items-${order.id}`}>
                    {order.items.map((item) => (
                      <div key={item.id} className={styles.itemRow}>
                        <span className={styles.thumb}>
                          <OptimizedImage
                            src={item.product.mainImage}
                            alt={item.product.nameAr}
                            width={40}
                            height={40}
                            sizes="40px"
                            className={styles.thumbImage}
                          />
                        </span>
                        <div className={styles.itemInfo}>
                          <a
                            href={`/products/${item.product.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.productLink}
                          >
                            {item.product.nameAr}
                            <ExternalLink className="mr-1 h-3 w-3" aria-hidden="true" />
                          </a>
                          <p className={styles.itemMeta}>
                            {item.product.sku ? <span dir="ltr">{item.product.sku}</span> : null}
                            {item.product.sku ? " · " : null}
                            سعر البيع: {item.price.toLocaleString("ar-YE")} ر.ي · الكمية: {item.quantity}
                          </p>
                          <p className={styles.itemMeta}>
                            المخزون الحالي: {item.product.stock} · التكلفة:{" "}
                            {item.product.costPrice == null
                              ? "—"
                              : `${item.product.costPrice.toLocaleString("ar-YE")} ر.ي`}
                            {" · "}
                            الربح:{" "}
                            {item.estimatedProfit == null
                              ? "—"
                              : `${item.estimatedProfit.toLocaleString("ar-YE")} ر.ي`}
                          </p>
                        </div>
                        <strong className={`${styles.itemTotal} ${styles.mono}`}>
                          {item.lineTotal.toLocaleString("ar-YE")} ر.ي
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
