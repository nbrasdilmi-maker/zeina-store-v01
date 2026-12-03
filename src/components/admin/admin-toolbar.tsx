"use client";

import { Loader2, RefreshCw, Search } from "lucide-react";
import styles from "./admin-theme.module.css";

export interface AdminToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  /** نص إضافي يوضّح ما يشمله البحث */
  searchHint?: string;
}

/** شريط الأدوات — يوضع أسفل الشريط العلوي (خارجه) حتى يبقى الشريط العلوي نظيفاً */
export function AdminToolbar({
  query,
  onQueryChange,
  onRefresh,
  refreshing,
  searchHint = "بحث في الطلبات والمستخدمين",
}: AdminToolbarProps) {
  const handleRefresh = () => {
    onRefresh();
    // التحديث اليدوي يُحدّث واجهة المتجر في نفس الصفحة فوراً
    window.dispatchEvent(new Event("zeina:refresh-store"));
  };

  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <label className="relative block flex-1">
        <span className="sr-only">بحث</span>
        <Search
          className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--z-text-subtle)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={searchHint}
          className={`${styles["zadmin-field"]} ps-9`}
        />
      </label>

      <div className="flex items-center gap-2">
        <span
          className={`${styles["zadmin-live"]} rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-2`}
        >
          اتصال لحظي
        </span>
        <button
          type="button"
          onClick={handleRefresh}
          aria-label="تحديث البيانات"
          className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} h-11 min-h-11 px-4 py-2`}
        >
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span className="text-xs">تحديث</span>
        </button>
      </div>
    </div>
  );
}
