"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import styles from "./admin-theme.module.css";

export type KpiTone = "gold" | "emerald" | "amber" | "slate";

export interface AdminKpiCardProps {
  label: string;
  value: number;
  /** نص يعرض أسفل الرقم (مثل «٦٤٬٠٠٠ ر.ي») */
  display: string;
  hint?: string;
  icon: LucideIcon;
  tone?: KpiTone;
  /** نسبة النمو (undefined = لا يوجد مؤشر) */
  growth?: number | null;
  /** هل تتوفر فترة سابقة للمقارنة؟ */
  hasBaseline?: boolean;
  index?: number;
  /** عند توفيره تصبح البطاقة زراً يفتح التفاصيل. */
  onClick?: () => void;
}

const TONE_CLASS: Record<KpiTone, string> = {
  gold: "",
  emerald: "zadmin-kpi-icon--emerald",
  amber: "zadmin-kpi-icon--amber",
  slate: "zadmin-kpi-icon--slate",
};

/** عدّاد تصاعدي ناعم للأرقام */
function useCountUp(target: number, duration = 700) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced || target === 0) {
      const frame = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(frame);
    }

    let frame = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return display;
}

export function AdminKpiCard({
  label,
  value,
  display,
  hint,
  icon: Icon,
  tone = "gold",
  growth,
  hasBaseline = true,
  index = 0,
  onClick,
}: AdminKpiCardProps) {
  const animated = useCountUp(value);
  const animatedText =
    typeof animated === "number" && display.includes("ر.ي")
      ? `${new Intl.NumberFormat("ar-YE", { maximumFractionDigits: 0 }).format(
          animated,
        )} ر.ي`
      : new Intl.NumberFormat("ar-YE", { maximumFractionDigits: 0 }).format(
          animated,
        );

  const content = (
    <>
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`${styles["zadmin-label-caps"]}`}>{label}</p>

        <p
          className={`${styles["zadmin-kpi-value"]} mt-1.5`}
          aria-label={display}
        >
          {animatedText}
        </p>

        {growth !== null && growth !== undefined && (
          <div className="mt-2">
            {hasBaseline ? (
              <span
                className={`${styles["zadmin-growth"]} ${
                  growth >= 0
                    ? styles["zadmin-growth-up"]
                    : styles["zadmin-growth-down"]
                }`}
              >
                {growth >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {Math.abs(growth)}% عن الفترة السابقة
              </span>
            ) : (
              <span
                className={`${styles["zadmin-growth"]} ${styles["zadmin-growth-neutral"]}`}
              >
                نشاط جديد
              </span>
            )}
          </div>
        )}

        {hint && (
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--z-text-subtle)]">
            {hint}
          </p>
        )}
      </div>

      <span className={`${styles["zadmin-kpi-icon"]} ${TONE_CLASS[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
    </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${styles["zadmin-kpi"]} ${styles["zadmin-kpiButton"]}`}
        style={{ animationDelay: `${index * 60}ms` }}
      >
        {content}
      </button>
    );
  }

  return (
    <article
      className={styles["zadmin-kpi"]}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      {content}
    </article>
  );
}
