"use client";

import { CheckCircle, DollarSign, Package, ShoppingBag, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import styles from "./agent-professional.module.css";

interface Stats {
  products: number;
  orders: number;
  revenue: number;
}

export function AgentStatsCards({
  stats,
  formatCurrency,
  onSelect,
}: {
  stats: Stats;
  formatCurrency: (amount: number) => string;
  onSelect: (tab: string) => void;
}) {
  const cards = [
    {
      tab: "products",
      label: "منتجاتي المنشورة",
      value: stats.products.toLocaleString("ar-YE"),
      icon: ShoppingBag,
      money: false,
      tone: "",
    },
    {
      tab: "orders",
      label: "طلبات قيد التنفيذ",
      value: stats.orders.toLocaleString("ar-YE"),
      icon: Package,
      money: false,
      tone: styles.statIconOrders,
    },
    {
      tab: "orders",
      label: "مبيعاتي المنجزة",
      value: formatCurrency(stats.revenue),
      icon: DollarSign,
      money: true,
      tone: styles.statIconRevenue,
    },
  ];

  return (
    <div className={styles.statsGrid}>
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            className={styles.statCard}
            onClick={() => onSelect(card.tab)}
            aria-label={`عرض ${card.label}`}
          >
            <div>
              <p className={styles.statLabel}>{card.label}</p>
              <p className={`${styles.statValue} ${card.money ? styles.statMoney : ""}`}>
                {card.value}
              </p>
            </div>
            <span className={`${styles.statIcon} ${card.tone}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function AgentOrderSubTabs({
  active,
  storeCount,
  onChange,
}: {
  active: string;
  storeCount: number;
  onChange: (tab: string) => void;
}) {
  return (
    <div className={styles.segmented} role="group" aria-label="نوع الطلبات">
      <button
        type="button"
        className={styles.segment}
        aria-pressed={active === "my-orders"}
        onClick={() => onChange("my-orders")}
      >
        <Package className="h-4 w-4" aria-hidden="true" />
        طلبياتي الخاصة
      </button>
      <button
        type="button"
        className={styles.segment}
        aria-pressed={active === "store-orders"}
        onClick={() => onChange("store-orders")}
      >
        <Store className="h-4 w-4" aria-hidden="true" />
        طلبات المتجر
        <span className={styles.countBadge}>{storeCount}</span>
      </button>
    </div>
  );
}

interface QueueOrder {
  id: string;
  status: string;
  governorate: string | null;
  items: Array<{
    quantity: number;
    product: { nameAr: string } | null;
  }>;
}

export function AgentStoreOrdersMobileCards({
  orders,
  onClaim,
  busyId,
}: {
  orders: QueueOrder[];
  onClaim: (orderId: string) => void;
  busyId: string | null;
}) {
  if (orders.length === 0) {
    return (
      <div className={styles.empty}>
        <span className={styles.emptyIcon}>
          <Package className="h-5 w-5" aria-hidden="true" />
        </span>
        لا توجد طلبات إضافية في المتجر حالياً.
      </div>
    );
  }

  return (
    <div className={styles.mobileList}>
      {orders.map((order) => (
        <article key={order.id} className={styles.mobileCard}>
          <div className={styles.mobileHead}>
            <span className={styles.mobileId}>#{order.id.slice(-6)}</span>
            <Badge className="border border-[var(--z-border-gold)] bg-[var(--z-accent-soft)] text-[var(--z-gold-ink)]">
              {order.status === "PENDING" ? "جديد" : "قيد التجهيز"}
            </Badge>
          </div>

          <div className={styles.mobileMeta}>
            <span>المحافظة: {order.governorate || "-"}</span>
            <span>{order.items?.length ?? 0} أصناف</span>
          </div>

          <div className={styles.mobileItems}>
            {order.items?.map((item, index) => (
              <div key={index} className={styles.mobileItem}>
                <span>{item.product?.nameAr || "منتج محذوف"}</span>
                <span className={styles.mobileItemQty}>× {item.quantity}</span>
              </div>
            ))}
          </div>

          <div className={styles.mobileActions}>
            {order.status === "PENDING" ? (
              <Button
                className={`${styles.actionBtn} ${styles.primaryBtn}`}
                onClick={() => onClaim(order.id)}
                disabled={busyId === order.id}
              >
                {busyId === order.id ? "جارٍ الاستلام…" : "استلام الطلب"}
              </Button>
            ) : (
              <Badge variant="outline" className={styles.actionBtn}>
                قيد التجهيز
              </Badge>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

export function AgentMobileHint() {
  return (
    <p className={styles.empty}>
      استخدم البطاقات على الجوال، والجدول على الشاشات الأكبر.
    </p>
  );
}
