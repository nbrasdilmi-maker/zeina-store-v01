"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Eye,
  Package,
  RefreshCw,
  Search,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrderEvents } from "@/hooks/use-order-events";
import { OrderDetailPro } from "./order-detail-pro";
import styles from "./admin-orders-panel.module.css";

interface AdminOrdersPanelProps {
  orders: any[];
  onRefresh: () => void;
  onUpdateStatus: (orderId: string, status: string) => void;
  onRejectPaymentProof: (orderId: string, reason: string) => Promise<boolean>;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
  getStatusBadge: (status: string) => ReactNode;
  loading?: boolean;
}

const FILTERS = [
  { id: "ALL", label: "الكل" },
  { id: "PENDING", label: "جديدة" },
  { id: "PROCESSING", label: "قيد التجهيز" },
  { id: "SHIPPED", label: "قيد التوصيل" },
  { id: "DELIVERED", label: "مسلّمة" },
  { id: "CANCELLED", label: "ملغية" },
];

function statusClass(status: string): string {
  if (status === "DELIVERED" || status === "COMPLETED") return styles.statusDone;
  if (status === "CANCELLED") return styles.statusBad;
  return "";
}

export function AdminOrdersPanel({
  orders,
  onRefresh,
  onUpdateStatus,
  onRejectPaymentProof,
  formatCurrency,
  formatDate,
  getStatusBadge,
  loading = false,
}: AdminOrdersPanelProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [selected, setSelected] = useState<any | null>(null);

  useOrderEvents(onRefresh);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesFilter = filter === "ALL" || order.status === filter;
      if (!matchesFilter) return false;
      if (!term) return true;
      return (
        String(order.id).toLowerCase().includes(term) ||
        (order.customer?.name || "").toLowerCase().includes(term) ||
        (order.customer?.phone || "").includes(term) ||
        (order.items || []).some((item: any) =>
          (item.product?.nameAr || "").toLowerCase().includes(term),
        )
      );
    });
  }, [orders, search, filter]);

  return (
    <>
      <section className={styles.panel}>
        <header className={styles.head}>
          <div>
            <h2 className={styles.headTitle}>إدارة الطلبات</h2>
            <p className={styles.headHint}>{orders.length} طلب في النظام — تحديث لحظي دائم</p>
          </div>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <Search className={styles.searchIcon} aria-hidden="true" />
              <input
                className={styles.searchInput}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالاسم أو رقم الطلب…"
                aria-label="بحث في الطلبات"
              />
            </div>
            <Button variant="outline" className={styles.refreshBtn} onClick={onRefresh} aria-label="تحديث الطلبات">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <div className={styles.filters} role="group" aria-label="تصفية الطلبات">
          {FILTERS.map((item) => {
            const count =
              item.id === "ALL"
                ? orders.length
                : orders.filter((order) => order.status === item.id).length;
            return (
              <button
                key={item.id}
                type="button"
                className={styles.filter}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
                <span className={styles.count}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.body}>
          {loading && orders.length === 0 ? (
            <div className={styles.grid}>
              {[0, 1, 2].map((item) => (
                <div key={item} className={styles.skeleton} aria-hidden="true" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className={styles.empty}>لا توجد طلبات مطابقة حالياً.</div>
          ) : (
            <div className={styles.grid}>
              {visible.map((order) => (
                <article key={order.id} className={styles.card}>
                  <header className={styles.cardHead}>
                    <div>
                      <span className={styles.orderId}>#{String(order.id).slice(-8)}</span>
                      <span className={styles.date}>{formatDate(order.createdAt)}</span>
                    </div>
                    <span className={`${styles.status} ${statusClass(order.status)}`}>
                      {order.status}
                    </span>
                  </header>

                  <div className={styles.cardBody}>
                    <div className={styles.customerRow}>
                      <span className={styles.avatar}>{(order.customer?.name || "م").charAt(0)}</span>
                      <div>
                        <p className={styles.customerName}>{order.customer?.name || "عميل"}</p>
                        <p className={styles.customerPhone}>{order.customer?.phone || "—"}</p>
                      </div>
                    </div>

                    <div className={styles.items}>
                      {(order.items || []).slice(0, 3).map((item: any, index: number) => (
                        <span key={index} className={styles.itemChip} title={item.product?.nameAr}>
                          {item.product?.nameAr || "منتج محذوف"}
                          <span className={styles.itemQty}>× {item.quantity}</span>
                        </span>
                      ))}
                      {(order.items || []).length > 3 && (
                        <span className={styles.itemChip}>+{(order.items || []).length - 3} أصناف</span>
                      )}
                    </div>

                    {order.agent && (
                      <p className={styles.preparedBy}>المجهّز: {order.agent.name}</p>
                    )}

                    <div className={styles.metaRow}>
                      <span className={styles.hint}>الإجمالي</span>
                      <span className={styles.amount}>{formatCurrency(order.totalAmount)}</span>
                    </div>

                    <div className={styles.actions}>
                      <Button variant="secondary" className={styles.action} onClick={() => setSelected(order)}>
                        <Eye className="ml-1 h-4 w-4" /> التفاصيل
                      </Button>
                      {order.status === "PENDING" && (
                        <Button variant="outline" className={styles.action} onClick={() => onUpdateStatus(order.id, "PROCESSING")}>
                          <Package className="ml-1 h-4 w-4" /> استلام
                        </Button>
                      )}
                      {order.status === "PROCESSING" && (
                        <Button variant="outline" className={styles.action} onClick={() => onUpdateStatus(order.id, "SHIPPED")}>
                          <Truck className="ml-1 h-4 w-4" /> شحن
                        </Button>
                      )}
                      {["PROCESSING", "SHIPPED"].includes(order.status) && (
                        <Button variant="outline" className={styles.action} onClick={() => onUpdateStatus(order.id, "DELIVERED")}>
                          <BadgeCheck className="ml-1 h-4 w-4" /> تسليم
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <OrderDetailPro
        isOpen={!!selected}
        onOpenChange={(open) => !open && setSelected(null)}
        order={selected}
        getStatusBadge={getStatusBadge}
        formatCurrency={formatCurrency}
        formatDate={formatDate}
        onRefresh={onRefresh}
        onUpdateStatus={onUpdateStatus}
        onRejectPaymentProof={onRejectPaymentProof}
      />
    </>
  );
}
