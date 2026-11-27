"use client";

import styles from "./order-tracking.module.css";

interface TrackingOrder {
  status: string;
  createdAt: string;
  preparedAt?: string | null;
  deliveryAssignedAt?: string | null;
  deliveryStatus?: string;
  deliveryAgentId?: string | null;
  deliveredAt?: string | null;
  deliveryFeePaid?: boolean;
  deliveryFeeToCollect?: number;
}

export function OrderTracking({
  order,
  formatDate,
  formatCurrency,
}: {
  order: TrackingOrder;
  formatDate: (date: string) => string;
  formatCurrency: (amount: number) => string;
}) {
  const delivered = order.deliveryStatus === "DELIVERED" || order.status === "DELIVERED";
  const withCaptain = Boolean(order.deliveryAgentId || order.deliveryAssignedAt);
  const preparing =
    Boolean(order.preparedAt) ||
    ["PROCESSING", "SHIPPED", "DELIVERED", "COMPLETED"].includes(order.status);

  const steps = [
    { label: "جديد", done: true, time: formatDate(order.createdAt) },
    { label: "يجهّزونه", done: preparing, time: order.preparedAt ? formatDate(order.preparedAt) : "—" },
    { label: "مع الكابتن", done: withCaptain, time: order.deliveryAssignedAt ? formatDate(order.deliveryAssignedAt) : "—" },
    { label: "تم التسليم", done: delivered, time: order.deliveredAt ? formatDate(order.deliveredAt) : "—" },
  ];

  const showCollection =
    withCaptain && !delivered && !order.deliveryFeePaid && (order.deliveryFeeToCollect || 0) > 0;

  return (
    <div className={styles.box}>
      <h3 className={styles.title}>مراحل طلبك</h3>
      <div className={styles.timeline}>
        {steps.map((step, index) => {
          const active = step.done && index === steps.filter((item) => item.done).length - 1 && !delivered;
          return (
            <span
              key={step.label}
              className={`${styles.step} ${step.done ? styles.stepDone : ""} ${active ? styles.stepActive : ""}`}
            >
              {step.label}
              <span className={styles.time}>{step.time}</span>
            </span>
          );
        })}
      </div>
      {showCollection && (
        <p className={styles.notice}>
          يرجى تسليم مبلغ {formatCurrency(order.deliveryFeeToCollect || 0)} للكابتن عند وصوله.
        </p>
      )}
    </div>
  );
}
