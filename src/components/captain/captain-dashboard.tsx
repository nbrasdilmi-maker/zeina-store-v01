"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  Clock,
  Home,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Package,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { ThemeToggle } from "@/components/admin/admin-theme-toggle";
import { NotificationBell } from "@/components/layout/notification-bell";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import { useCaptainOrders, type CaptainOrder } from "@/hooks/use-captain-orders";
import styles from "./captain-dashboard.module.css";

interface CaptainDashboardProps {
  user: { id: string; name: string; email: string; phone: string };
  onLogout: () => void;
  onViewStore?: () => void;
}

type Filter = "all" | "assigned" | "picked" | "delivered" | "fees";

const STATUS_LABEL: Record<string, string> = {
  NONE: "جديد",
  ASSIGNED: "مسند إليك",
  PICKED_UP: "قيد التوصيل",
  DELIVERED: "تم التسليم",
  FAILED: "تعذّر التسليم",
};

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "الكل" },
  { value: "assigned", label: "جديدة" },
  { value: "picked", label: "قيد التوصيل" },
  { value: "delivered", label: "مسلّمة" },
  { value: "fees", label: "رسوم مطلوبة" },
];

function matches(order: CaptainOrder, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "assigned") return order.deliveryStatus === "ASSIGNED";
  if (filter === "picked") return order.deliveryStatus === "PICKED_UP";
  if (filter === "delivered") return order.deliveryStatus === "DELIVERED";
  return !order.deliveryFeePaid && order.deliveryFeeToCollect > 0;
}

function stepState(order: CaptainOrder): Array<"done" | "on" | "off"> {
  const status = order.deliveryStatus;
  if (status === "DELIVERED") return ["done", "done", "done"];
  if (status === "PICKED_UP") return ["done", "on", "off"];
  if (status === "ASSIGNED") return ["on", "off", "off"];
  return ["off", "off", "off"];
}

export function CaptainDashboard({
  user,
  onLogout,
  onViewStore,
}: CaptainDashboardProps) {
  const toast = useLuxuryToast();
  const { orders, loading, error, deliver } = useCaptainOrders(user.id);
  const [filter, setFilter] = useState<Filter>("all");
  const [deliveringId, setDeliveringId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: orders.length,
      assigned: orders.filter((order) => order.deliveryStatus === "ASSIGNED").length,
      picked: orders.filter((order) => order.deliveryStatus === "PICKED_UP").length,
      delivered: orders.filter((order) => order.deliveryStatus === "DELIVERED").length,
      fees: orders.filter(
        (order) => !order.deliveryFeePaid && order.deliveryFeeToCollect > 0,
      ).length,
    }),
    [orders],
  );

  const visibleOrders = orders.filter((order) => matches(order, filter));

  const handleDeliver = async (orderId: string) => {
    setDeliveringId(orderId);
    try {
      await deliver(orderId);
      toast.success("تم التسليم", "تم تحديث حالة الطلب وإشعار الإدارة.");
    } catch (err) {
      toast.error("خطأ", err instanceof Error ? err.message : "تعذّر تأكيد التسليم");
    } finally {
      setDeliveringId(null);
    }
  };

  return (
    <div className={`${styles.panel} zpanel`} data-zpanel="">
      <header className={styles.header}>
        <div className="container mx-auto px-4">
          <div className={styles.headerInner}>
            <div className={styles.brand}>
              <Link href="/products" aria-label="زينة — الصفحة الرئيسية">
                <OptimizedImage
                  src="/zeina-logo-header.webp"
                  alt="زينة"
                  width={600}
                  height={200}
                  sizes="120px"
                  loading="eager"
                  className={styles.brandImg}
                />
              </Link>
              <span className={styles.roleBadge}>كابتن</span>
            </div>

            <div className={styles.actions}>
              {onViewStore && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onViewStore}
                  className={`${styles.hideMobile} ${styles.outlineBtn} gap-2 px-3`}
                >
                  <Home className="h-4 w-4" />
                  المتجر
                </Button>
              )}
              <ThemeToggle className={styles.iconBtn} />
              <NotificationBell userId={user.id} />
              <Avatar className={styles.avatar}>
                <AvatarFallback className="bg-[var(--z-accent)] text-[var(--z-on-cta)]">
                  {user.name.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <Button
                variant="ghost"
                size="icon"
                onClick={onLogout}
                className={styles.iconBtn}
                aria-label="تسجيل الخروج"
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className={styles.layout}>
        <aside className={styles.side}>
          <section className={styles.panelCard}>
            <header className={styles.panelHead}>
              <h2 className={styles.panelTitle}>ملخص الطلبات</h2>
            </header>
            <div className={styles.panelBody}>
              {FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={styles.statRow}
                  aria-pressed={filter === item.value}
                  onClick={() => setFilter(item.value)}
                >
                  <span>{item.label}</span>
                  <span className={styles.statCount}>{counts[item.value]}</span>
                </button>
              ))}
            </div>
          </section>

          <section className={styles.panelCard}>
            <header className={styles.panelHead}>
              <h2 className={styles.panelTitle}>إرشادات سريعة</h2>
            </header>
            <div className={styles.panelBody}>
              <p className={styles.helpText}>
                تظهر هنا الطلبات المسندة إليك فقط. حدّث حالتها بعد التسليم ليصل الإشعار للإدارة فوراً.
              </p>
              <ul className={styles.helpList}>
                <li>تحقق من اسم العميل ورقمه قبل التوجه.</li>
                <li>استخدم رابط الموقع إذا وُجد.</li>
                <li>رسوم التوصيل تظهر منفصلة عن قيمة الطلب.</li>
              </ul>
            </div>
          </section>
        </aside>

        <main className={styles.main}>
          <div className={styles.mainHead}>
            <div>
              <h1 className={styles.greeting}>طلباتي، {user.name}</h1>
              <p className={styles.subText}>تابع التسليمات المسندة إليك من مكان واحد.</p>
            </div>
            <div className={styles.segmented} role="group" aria-label="تصفية الطلبات">
              {FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={styles.segment}
                  aria-pressed={filter === item.value}
                  onClick={() => setFilter(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {error && <div className={styles.empty}>{error}</div>}

          {loading && orders.length === 0 ? (
            <div className={styles.grid}>
              {[0, 1, 2].map((item) => (
                <div key={item} className={styles.skeleton} aria-hidden="true" />
              ))}
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <Package className="h-5 w-5" aria-hidden="true" />
              </span>
              لا توجد طلبات في هذا التصنيف حالياً.
            </div>
          ) : (
            <div className={styles.grid}>
              {visibleOrders.map((order) => {
                const isDone = order.deliveryStatus === "DELIVERED";
                const canDeliver = ["ASSIGNED", "PICKED_UP"].includes(order.deliveryStatus);
                const steps = stepState(order);
                return (
                  <article key={order.id} className={styles.card}>
                    <header className={styles.cardHead}>
                      <div>
                        <span className={styles.orderId}>#{order.id.slice(-8)}</span>
                        <span className={styles.date}>
                          {new Date(order.createdAt).toLocaleDateString("ar-YE")}
                        </span>
                      </div>
                      <span className={`${styles.status} ${isDone ? styles.statusDone : ""}`}>
                        {STATUS_LABEL[order.deliveryStatus] || order.deliveryStatus}
                      </span>
                    </header>

                    <div className={styles.cardBody}>
                      <div className={styles.customer}>
                        <span className={styles.customerAvatar}>
                          {(order.customer?.name || "ع").charAt(0)}
                        </span>
                        <div>
                          <p className={styles.customerName}>{order.customer?.name || "عميل"}</p>
                          <p className={styles.customerPhone}>
                            {order.customer?.phone || order.phone}
                          </p>
                        </div>
                      </div>

                      <div className={styles.infoLine}>
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {[order.governorate, order.address].filter(Boolean).join(" — ")}
                        </span>
                      </div>
                      {order.locationUrl && (
                        <div className={styles.infoLine}>
                          <Navigation className="h-4 w-4" aria-hidden="true" />
                          <a
                            href={order.locationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.link}
                          >
                            فتح موقع التوصيل
                          </a>
                        </div>
                      )}
                      {order.deliveryNote && (
                        <div className={styles.infoLine}>
                          <User className="h-4 w-4" aria-hidden="true" />
                          <span className={styles.muted}>{order.deliveryNote}</span>
                        </div>
                      )}

                      <div className={styles.items}>
                        {order.items.map((item, index) => (
                          <div key={index} className={styles.itemRow}>
                            <OptimizedImage
                              src={item.product.mainImage}
                              alt={item.product.nameAr}
                              width={40}
                              height={40}
                              sizes="40px"
                              className="h-10 w-10 rounded-lg object-cover"
                            />
                            <span className={styles.itemName}>{item.product.nameAr}</span>
                            <span className={styles.qty}>× {item.quantity}</span>
                          </div>
                        ))}
                      </div>

                      <div className={styles.fee}>
                        <span>رسوم التوصيل</span>
                        <span className={order.deliveryFeePaid ? styles.feePaid : ""}>
                          {order.deliveryFeePaid
                            ? "مدفوعة"
                            : order.deliveryFeeToCollect > 0
                              ? `${order.deliveryFeeToCollect.toLocaleString("ar-YE")} ر.ي`
                              : "لا توجد"}
                        </span>
                      </div>

                      <div className={styles.steps} aria-label="مرحلة التوصيل">
                        {[
                          { label: "مسند", state: steps[0] },
                          { label: "قيد التوصيل", state: steps[1] },
                          { label: "مُسلّم", state: steps[2] },
                        ].map((step) => (
                          <span
                            key={step.label}
                            className={`${styles.step} ${
                              step.state === "done"
                                ? styles.stepDone
                                : step.state === "on"
                                  ? styles.stepOn
                                  : ""
                            }`}
                          >
                            {step.label}
                          </span>
                        ))}
                      </div>

                      {canDeliver && (
                        <Button
                          className={styles.deliverBtn}
                          onClick={() => handleDeliver(order.id)}
                          disabled={deliveringId === order.id}
                        >
                          {deliveringId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <>
                              <CheckCircle className="ml-2 h-4 w-4" />
                              تأكيد التسليم
                            </>
                          )}
                        </Button>
                      )}
                      {isDone && order.deliveredAt && (
                        <p className={`${styles.muted} flex items-center gap-1 text-xs`}>
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          سُلم في {new Date(order.deliveredAt).toLocaleString("ar-YE")}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
