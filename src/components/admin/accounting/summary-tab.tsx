"use client";

import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Loader2, Scale, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchWithAuth } from "@/lib/api-client";
import styles from "./summary-tab.module.css";

interface Summary {
  revenue: number;
  refunds: number;
  expenses: number;
  net: number;
  orders: number;
}

interface SeriesPoint {
  date: string;
  label: string;
  revenue: number;
  expenses: number;
}

export function SummaryTab() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    let active = true;
    fetchWithAuth(`/api/admin/accounting/summary?${params.toString()}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) throw new Error("load failed");
        const data = await response.json().catch(() => ({}));
        setSummary(data.summary ?? null);
        setSeries(Array.isArray(data.series) ? data.series : []);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر تحميل الملخص. أعد المحاولة.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [from, to]);

  const money = (value: number) => `${value.toLocaleString("ar-YE")} ر.ي`;
  const max = Math.max(1, ...series.map((point) => Math.max(point.revenue, point.expenses)));

  return (
    <section className={styles.panel} dir="rtl" aria-labelledby="summary-title">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title} id="summary-title">ملخص المحاسبة</h2>
          <p className={styles.hint}>
            المبيعات تُحتسب عند التسليم، والمرتجعات عند الاسترداد، والمصروفات عند إدخالها.
          </p>
        </div>
        <div className={styles.filters}>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="summary-from">من</Label>
            <Input
              id="summary-from"
              type="date"
              className={styles.input}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="summary-to">إلى</Label>
            <Input
              id="summary-to"
              type="date"
              className={styles.input}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        </div>
      </header>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          جارٍ تحميل الملخص…
        </div>
      ) : (
        <>
          <div className={styles.cards}>
            <div className={styles.card}>
              <span className={styles.cardLabel}><ArrowUpRight aria-hidden="true" /> المبيعات</span>
              <strong className={`${styles.cardValue} ${styles.mono}`}>{money(summary?.revenue || 0)}</strong>
              <span className={styles.cardMeta}>{summary?.orders || 0} طلب مسلَّم</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardLabel}><ArrowDownRight aria-hidden="true" /> المرتجعات</span>
              <strong className={`${styles.cardValue} ${styles.mono}`}>{money(summary?.refunds || 0)}</strong>
              <span className={styles.cardMeta}>مستردة فعلياً</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardLabel}><Wallet aria-hidden="true" /> المصروفات</span>
              <strong className={`${styles.cardValue} ${styles.mono}`}>{money(summary?.expenses || 0)}</strong>
              <span className={styles.cardMeta}>خلال الفترة</span>
            </div>
            <div className={`${styles.card} ${styles.cardNet}`}>
              <span className={styles.cardLabel}><Scale aria-hidden="true" /> صافي الربح</span>
              <strong className={`${styles.cardValue} ${styles.mono}`}>{money(summary?.net || 0)}</strong>
              <span className={styles.cardMeta}>مبيعات − مرتجعات − مصروفات</span>
            </div>
          </div>

          <div className={styles.chartCard}>
            <h3 className={styles.chartTitle}>آخر 7 أيام</h3>
            <div
              className={styles.chart}
              role="img"
              aria-label="رسم بياني للمبيعات والمصروفات خلال آخر 7 أيام"
            >
              {series.map((point) => (
                <div key={point.date} className={styles.barGroup}>
                  <div className={styles.bars}>
                    <div
                      className={`${styles.bar} ${styles.barRevenue}`}
                      style={{ height: `${Math.max(4, (point.revenue / max) * 100)}%` }}
                      title={`مبيعات: ${money(point.revenue)}`}
                    />
                    <div
                      className={`${styles.bar} ${styles.barExpense}`}
                      style={{ height: `${Math.max(4, (point.expenses / max) * 100)}%` }}
                      title={`مصروفات: ${money(point.expenses)}`}
                    />
                  </div>
                  <span className={styles.barLabel}>{point.label}</span>
                </div>
              ))}
            </div>
            <div className={styles.legend}>
              <span><i className={`${styles.dot} ${styles.dotRevenue}`} /> مبيعات</span>
              <span><i className={`${styles.dot} ${styles.dotExpense}`} /> مصروفات</span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
