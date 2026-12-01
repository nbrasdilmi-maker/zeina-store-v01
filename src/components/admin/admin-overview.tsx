"use client";

import { useMemo } from "react";
import {
  Activity,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  Package,
  ShoppingBag,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AdminKpiCard } from "./admin-kpi-card";
import { AdminRevenueChart, AdminStatusChart } from "./admin-charts";
import { AdminDataTable } from "./admin-data-table";
import styles from "./admin-theme.module.css";

export interface OverviewStats {
  users: { total: number; customers: number; agents: number };
  products: number;
  orders: {
    total: number;
    pending: number;
    processing: number;
    completed: number;
  };
  revenue: number;
}

export interface OverviewOrder {
  id: string;
  status: string;
  paymentStatus?: string;
  totalAmount: number;
  createdAt: string;
  customer?: { name?: string };
  customerName?: string;
  items?: Array<{ quantity: number }>;
}

export interface OverviewUser {
  id: string;
  isVerified: boolean;
}

export interface AdminOverviewProps {
  loading: boolean;
  stats: OverviewStats | null;
  orders: OverviewOrder[];
  users: OverviewUser[];
  revenueSeries: { date: string; label: string; value: number }[];
  statusChart: { name: string; value: number; color: string }[];
  growth: { revenue: number; orders: number; hasBaseline: boolean };
  formatCurrency: (value: number) => string;
  formatDate: (value: string) => string;
  onNavigate: (tabId: string) => void;
  /** فتح تفاصيل الإيرادات داخل المحاسبة. */
  onRevenueClick?: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "قيد الانتظار",
  PROCESSING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التوصيل",
  COMPLETED: "منجز",
  CANCELLED: "ملغي",
};

const STATUS_TONE: Record<string, string> = {
  PENDING: "zadmin-badge-warning",
  PROCESSING: "zadmin-badge-gold",
  SHIPPED: "zadmin-badge-gold",
  DELIVERED: "zadmin-badge-success",
  COMPLETED: "zadmin-badge-success",
  CANCELLED: "zadmin-badge-danger",
};

const PAYMENT_LABEL: Record<string, string> = {
  PENDING: "بانتظار الدفع",
  CONFIRMED: "مؤكد",
  REJECTED: "مرفوض",
};

export function AdminOverview({
  loading,
  stats,
  orders,
  users,
  revenueSeries,
  statusChart,
  growth,
  formatCurrency,
  formatDate,
  onNavigate,
  onRevenueClick,
}: AdminOverviewProps) {
  const kpis = useMemo(
    () => [
      {
        id: "revenue",
        label: "الإيرادات",
        value: stats?.revenue ?? 0,
        display: formatCurrency(stats?.revenue ?? 0),
        hint: onRevenueClick
          ? "إجمالي المبيعات المحققة · اضغط لعرض التفاصيل في المحاسبة"
          : "إجمالي المبيعات المحققة",
        icon: CircleDollarSign,
        tone: "gold" as const,
        growth: growth.revenue,
      },
      {
        id: "orders",
        label: "الطلبات",
        value: stats?.orders.total ?? 0,
        display: new Intl.NumberFormat("ar-YE").format(
          stats?.orders.total ?? 0,
        ),
        hint: `${new Intl.NumberFormat("ar-YE").format(
          stats?.orders.pending ?? 0,
        )} قيد الانتظار · ${new Intl.NumberFormat("ar-YE").format(
          stats?.orders.processing ?? 0,
        )} قيد التجهيز`,
        icon: ClipboardList,
        tone: "amber" as const,
        growth: growth.orders,
      },
      {
        id: "products",
        label: "المنتجات",
        value: stats?.products ?? 0,
        display: new Intl.NumberFormat("ar-YE").format(stats?.products ?? 0),
        hint: "منتج نشط في الكتالوج",
        icon: Boxes,
        tone: "slate" as const,
        growth: null,
      },
      {
        id: "users",
        label: "المستخدمون",
        value: stats?.users.total ?? 0,
        display: new Intl.NumberFormat("ar-YE").format(
          stats?.users.total ?? 0,
        ),
        hint: `${new Intl.NumberFormat("ar-YE").format(
          stats?.users.customers ?? 0,
        )} عميل · ${new Intl.NumberFormat("ar-YE").format(
          stats?.users.agents ?? 0,
        )} مساعد`,
        icon: Users,
        tone: "emerald" as const,
        growth: null,
      },
    ],
    [stats, growth, formatCurrency, onRevenueClick],
  );

  if (loading) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-live="polite"
        aria-label="جارٍ تحميل البيانات"
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={`${styles["zadmin-kpi"]} space-y-3`}>
              <div className={`${styles["zadmin-skeleton"]} h-11 w-11`} />
              <div className={`${styles["zadmin-skeleton"]} h-7 w-24`} />
              <div className={`${styles["zadmin-skeleton"]} h-4 w-32`} />
            </div>
          ))}
        </div>
        <div className={`${styles["zadmin-skeleton"]} h-64 w-full`} />
      </div>
    );
  }

  const recentOrders = orders.slice(0, 8);

  return (
    <div className="space-y-5">
      {/* ===== المؤشرات ===== */}
      <section
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
        aria-label="المؤشرات"
      >
        {kpis.map((kpi, index) => (
          <AdminKpiCard
            key={kpi.id}
            index={index}
            label={kpi.label}
            value={kpi.value}
            display={kpi.display}
            hint={kpi.hint}
            icon={kpi.icon}
            tone={kpi.tone}
            growth={kpi.growth}
            hasBaseline={growth.hasBaseline}
            onClick={kpi.id === "revenue" ? onRevenueClick : undefined}
          />
        ))}
      </section>

      {/* ===== الرسم البياني ===== */}
      <AdminRevenueChart data={revenueSeries} />

      {/* ===== التوزيع + الإجراءات السريعة ===== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <AdminStatusChart data={statusChart} />

        <section
          className={`${styles["zadmin-glass"]} p-4 lg:p-5`}
          aria-label="إجراءات سريعة"
        >
          <h2 className={`${styles["zadmin-section-title"]} mb-3`}>
            إجراءات سريعة
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { id: "users", label: "إدارة المستخدمين", icon: Users },
              { id: "orders", label: "إدارة الطلبات", icon: ClipboardList },
              { id: "catalog", label: "إدارة الكتالوج", icon: Package },
            ].map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => onNavigate(action.id)}
                className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} flex-col gap-2 py-4 text-xs`}
              >
                <action.icon className="h-5 w-5" />
                <span>{action.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-4">
            <h3 className="mb-3 text-sm font-bold text-[var(--z-primary)]">
              حالة النظام
            </h3>
            <ul className="space-y-2.5 text-sm">
              {[
                {
                  label: "قاعدة البيانات",
                  value: "متصلة",
                  icon: Activity,
                },
                {
                  label: "الطلبات قيد الانتظار",
                  value: new Intl.NumberFormat("ar-YE").format(
                    stats?.orders.pending ?? 0,
                  ),
                  icon: ClipboardList,
                },
                {
                  label: "المنتجات النشطة",
                  value: new Intl.NumberFormat("ar-YE").format(
                    stats?.products ?? 0,
                  ),
                  icon: Boxes,
                },
                {
                  label: "المستخدمون الموثّقون",
                  value: new Intl.NumberFormat("ar-YE").format(
                    users.filter((row) => row.isVerified).length,
                  ),
                  icon: ShieldCheck,
                },
              ].map((row) => (
                <li
                  key={row.label}
                  className="flex items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-2.5"
                >
                  <row.icon
                    className="h-4 w-4 shrink-0 text-[var(--z-accent-strong)]"
                    aria-hidden="true"
                  />
                  <span className="flex-1 text-[var(--z-text-muted)]">
                    {row.label}
                  </span>
                  <span className="font-bold text-[var(--z-primary)]">
                    {row.value}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* ===== آخر الطلبات ===== */}
      <section
        className={`${styles["zadmin-glass"]} p-4 lg:p-5`}
        aria-label="آخر الطلبات"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className={`${styles["zadmin-section-title"]}`}>
            آخر الطلبات
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("orders")}
            className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} min-h-10 px-4 py-1.5 text-xs`}
          >
            عرض الكل
          </button>
        </div>

        <AdminDataTable
          caption="آخر الطلبات"
          rows={recentOrders}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "id",
              header: "رقم الطلب",
              cell: (row) => (
                <span
                  className="font-mono text-xs font-bold text-[var(--z-primary)]"
                  dir="ltr"
                >
                  #{row.id.slice(-8)}
                </span>
              ),
            },
            {
              key: "customer",
              header: "العميل",
              cell: (row) => (
                <div>
                  <p className="font-semibold text-[var(--z-text)]">
                    {row.customer?.name || row.customerName || "عميلة مسجّلة"}
                  </p>
                  <p className="text-xs text-[var(--z-text-subtle)]">
                    {row.items?.length || 0} منتج
                  </p>
                </div>
              ),
            },
            {
              key: "status",
              header: "الحالة",
              cell: (row) => (
                <span
                  className={`${styles["zadmin-badge"]} ${
                    STATUS_TONE[row.status] || styles["zadmin-badge-neutral"]
                  }`}
                >
                  {STATUS_LABEL[row.status] || row.status}
                </span>
              ),
            },
            {
              key: "payment",
              header: "الدفع",
              cell: (row) => (
                <span
                  className={`${styles["zadmin-badge"]} ${
                    row.paymentStatus === "CONFIRMED"
                      ? styles["zadmin-badge-success"]
                      : row.paymentStatus === "REJECTED"
                        ? styles["zadmin-badge-danger"]
                        : styles["zadmin-badge-warning"]
                  }`}
                >
                  {PAYMENT_LABEL[row.paymentStatus || "PENDING"]}
                </span>
              ),
            },
            {
              key: "total",
              header: "الإجمالي",
              cell: (row) => (
                <span className="font-bold text-[var(--z-primary)]">
                  {formatCurrency(row.totalAmount)}
                </span>
              ),
            },
            {
              key: "date",
              header: "التاريخ",
              cell: (row) => (
                <span className="text-xs text-[var(--z-text-muted)]">
                  {formatDate(row.createdAt)}
                </span>
              ),
            },
          ]}
          renderCard={(row) => (
            <div className={styles["zadmin-order-card"]}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-mono text-xs font-bold text-[var(--z-primary)]"
                  dir="ltr"
                >
                  #{row.id.slice(-8)}
                </span>
                <span
                  className={`${styles["zadmin-badge"]} ${
                    STATUS_TONE[row.status] || styles["zadmin-badge-neutral"]
                  }`}
                >
                  {STATUS_LABEL[row.status] || row.status}
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--z-text)]">
                {row.customer?.name || row.customerName || "عميلة مسجّلة"}
              </p>
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--z-text-muted)]">
                <span>{formatCurrency(row.totalAmount)}</span>
                <span>{formatDate(row.createdAt)}</span>
              </div>
            </div>
          )}
          emptyState={
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <span className={styles["zadmin-kpi-icon"]}>
                <ShoppingBag className="h-5 w-5" />
              </span>
              <p className="text-sm font-bold text-[var(--z-primary)]">
                لا توجد طلبات بعد
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-[var(--z-text-muted)]">
                عند وصول أول طلب من المتجر سيظهر هنا مباشرة مع حالته وتفاصيل الدفع.
              </p>
            </div>
          }
        />
      </section>
    </div>
  );
}
