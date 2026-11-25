"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { useAdminChartTheme } from "./admin-chart-theme";
import styles from "./admin-theme.module.css";

const formatter = new Intl.NumberFormat("ar-YE", { maximumFractionDigits: 0 });

export interface RevenuePoint {
  date: string;
  label: string;
  value: number;
}

export interface StatusSlice {
  name: string;
  value: number;
  color: string;
}

/** رسم المسار الزمني للإيرادات — بتدرّج ذهبي ناعم وتلميح فاخر */
export function AdminRevenueChart({ data }: { data: RevenuePoint[] }) {
  const palette = useAdminChartTheme();
  const total = useMemo(
    () => data.reduce((sum, point) => sum + point.value, 0),
    [data],
  );

  return (
    <section
      className={`${styles["zadmin-glass"]} p-4 lg:p-5`}
      aria-label="تحليل الإيرادات"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`${styles["zadmin-section-title"]}`}>
            الإيرادات خلال آخر 7 أيام
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--z-text-subtle)]">
            مبنية على الطلبات المؤكَّدة فعلياً في المتجر
          </p>
        </div>
        <span
          className={`${styles["zadmin-growth"]} ${styles["zadmin-growth-up"]}`}
        >
          <TrendingUp className="h-3 w-3" />
          {formatter.format(total)} ر.ي خلال الأسبوع
        </span>
      </div>

      <div className={`${styles["zadmin-chart-wrap"]} h-56 w-full sm:h-64`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 6, right: 4, bottom: 0, left: 4 }}
          >
            <defs>
              <linearGradient id="zRevenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={palette.accent}
                  stopOpacity={0.55}
                />
                <stop
                  offset="100%"
                  stopColor={palette.accent}
                  stopOpacity={0.04}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke={palette.border}
              strokeDasharray="4 6"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: palette.textSubtle, fontSize: 11 }}
              axisLine={{ stroke: palette.border }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: palette.textSubtle, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={58}
              tickFormatter={(value: number) => formatter.format(value)}
            />
            <Tooltip
              cursor={{ stroke: palette.accent, strokeWidth: 1 }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                return (
                  <div className={styles["zadmin-tooltip"]}>
                    <div className={styles["zadmin-tooltip-label"]}>{label}</div>
                    <div className="font-bold">
                      {formatter.format(Number(payload[0].value))} ر.ي
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={palette.accentStrong}
              strokeWidth={2.5}
              fill="url(#zRevenueFill)"
              dot={{ r: 3, fill: palette.accent, strokeWidth: 0 }}
              activeDot={{ r: 5, fill: palette.primary, strokeWidth: 0 }}
              animationDuration={650}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

/** رسم توزيع الطلبات حسب الحالة — حلقي مع وسيلة إيضاح */
export function AdminStatusChart({ data }: { data: StatusSlice[] }) {
  const palette = useAdminChartTheme();
  return (
    <section
      className={`${styles["zadmin-glass"]} p-4 lg:p-5`}
      aria-label="توزيع الطلبات حسب الحالة"
    >
      <h2 className={`${styles["zadmin-section-title"]} mb-3`}>
        توزيع الطلبات
      </h2>

      {data.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="text-sm font-bold text-[var(--z-primary)]">
            لا توجد طلبات بعد
          </p>
          <p className="text-xs leading-relaxed text-[var(--z-text-muted)]">
            سيظهر توزيع الحالات هنا فور وصول أول طلب.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col">
          <div
            className={`${styles["zadmin-chart-wrap"]} h-44 w-full sm:w-44`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                  stroke={palette.surface}
                  strokeWidth={2}
                  animationDuration={650}
                >
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className={styles["zadmin-tooltip"]}>
                        <div className={styles["zadmin-tooltip-label"]}>
                          {payload[0].name}
                        </div>
                        <div className="font-bold">
                          {payload[0].value} طلب
                        </div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="w-full space-y-2 text-sm">
            {data.map((entry) => (
              <li key={entry.name} className="flex items-center gap-2">
                <span
                  className={styles["zadmin-legend-dot"]}
                  style={{ background: entry.color }}
                  aria-hidden="true"
                />
                <span className="flex-1 text-[var(--z-text-muted)]">
                  {entry.name}
                </span>
                <span className="font-bold text-[var(--z-primary)]">
                  {entry.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
