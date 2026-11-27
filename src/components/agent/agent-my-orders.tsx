"use client";

import { useState } from "react";
import { Eye, MapPin, MessageCircle, Package, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import styles from "./agent-my-orders.module.css";

export interface AgentOrderDTO {
  id: string;
  status: string;
  createdAt: string;
  address: string;
  governorate: string | null;
  phone: string;
  paymentStatus: string | null;
  agentId: string | null;
  customer: { id: string; name: string; phone: string; email: string } | null;
  items: Array<{
    quantity: number;
    product: { nameAr: string; mainImage: string | null; sku: string | null };
  }>;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "قيد الانتظار",
  PROCESSING: "قيد التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
};

interface AgentMyOrdersProps {
  orders: AgentOrderDTO[];
  onRefresh: () => void;
  onContact: (phone: string, name: string, orderId: string) => void;
}

export function AgentMyOrders({
  orders,
  onRefresh,
  onContact,
}: AgentMyOrdersProps) {
  const toast = useLuxuryToast();
  const [selected, setSelected] = useState<AgentOrderDTO | null>(null);

  const active = orders.filter(
    (order) => order.status !== "COMPLETED" && order.status !== "CANCELLED",
  );
  const completed = orders.filter((order) => order.status === "COMPLETED");

  return (
    <div className={styles.section}>
      <div className={styles.toolbar}>
        <div>
          <h3 className={styles.title}>طلبياتي ({active.length})</h3>
          <p className={styles.hint}>البيانات التشغيلية فقط — لا تظهر قيم مالية.</p>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} className={styles.action}>
          <RefreshCw className="ml-2 h-4 w-4" />
          تحديث
        </Button>
      </div>

      {active.length === 0 ? (
        <div className={styles.empty}>
          <Package className="mx-auto mb-2 h-8 w-8 opacity-40" aria-hidden="true" />
          لا توجد طلبات حالياً.
        </div>
      ) : (
        active.map((order) => (
          <article key={order.id} className={styles.card}>
            <div className={styles.cardHead}>
              <span className={styles.orderId}>#{order.id.slice(-8)}</span>
              <span className={styles.badge}>
                {STATUS_LABEL[order.status] || order.status}
              </span>
            </div>

            <p className={styles.customer}>{order.customer?.name || "عميل"}</p>
            <p className={styles.phone}>{order.customer?.phone || order.phone}</p>
            <p className={`${styles.meta} ${styles.metaMuted}`}>
              <MapPin className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
              {[order.governorate, order.address].filter(Boolean).join(" — ")}
            </p>

            <div className={styles.items}>
              {order.items.map((item, index) => (
                <span key={index} className={styles.item}>
                  {item.product.nameAr}
                  <span className={styles.qty}>× {item.quantity}</span>
                </span>
              ))}
            </div>

            <div className={styles.actions}>
              <Button
                variant="secondary"
                className={styles.action}
                onClick={() => setSelected(order)}
              >
                <Eye className="ml-2 h-4 w-4" />
                التفاصيل
              </Button>
              <Button
                variant="outline"
                className={styles.action}
                onClick={() =>
                  onContact(
                    order.customer?.phone || order.phone,
                    order.customer?.name || "العميل",
                    order.id,
                  )
                }
              >
                <MessageCircle className="ml-2 h-4 w-4" />
                تواصل
              </Button>
            </div>
          </article>
        ))
      )}

      {completed.length > 0 && (
        <div className={`${styles.card} ${styles.completed}`}>
          <h3 className={`${styles.title} ${styles.completedHead}`}>
            طلبات منجزة ({completed.length})
          </h3>
          <div className={styles.items}>
            {completed.map((order) => (
              <span key={order.id} className={styles.item}>
                #{order.id.slice(-8)} — {order.customer?.name || "عميل"}
              </span>
            ))}
          </div>
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>طلب #{selected?.id.slice(-8)}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[var(--z-text-muted)]">الحالة</span>
                <Badge className="bg-[var(--z-accent-soft)] text-[var(--z-gold-ink)]">
                  {STATUS_LABEL[selected.status] || selected.status}
                </Badge>
              </div>
              <div>
                <p className="font-bold">{selected.customer?.name || "عميل"}</p>
                <p className="text-sm text-[var(--z-text-muted)]" dir="ltr">
                  {selected.customer?.phone || selected.phone}
                </p>
              </div>
              <p className="text-sm">
                <MapPin className="ml-1 inline h-4 w-4 text-[var(--z-accent)]" />
                {[selected.governorate, selected.address].filter(Boolean).join(" — ")}
              </p>
              <div className={styles.items}>
                {selected.items.map((item, index) => (
                  <span key={index} className={styles.item}>
                    {item.product.nameAr}
                    <span className={styles.qty}>× {item.quantity}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
