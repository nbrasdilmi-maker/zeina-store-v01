"use client";

import { LogOut, Menu, Store, X } from "lucide-react";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "./admin-theme-toggle";
import styles from "./admin-theme.module.css";

export interface AdminHeaderProps {
  user: { id: string; name: string; email: string; role: string };
  title: string;
  /** حالة فتح قائمة الأقسام (الجوال) */
  navOpen?: boolean;
  onOpenNav: () => void;
  onLogout: () => void;
  onViewStore?: () => void;
}

/**
 * الشريط العلوي — مُب��ّط عمداً:
 * اسم لوحة التحكم + الإشعارات + الوضع الليلي + المتجر + تسجيل الخروج.
 */
export function AdminHeader({
  user,
  title,
  navOpen = false,
  onOpenNav,
  onLogout,
  onViewStore,
}: AdminHeaderProps) {
  return (
    <header className={styles["zadmin-header"]}>
      <div className="relative">
        <div className={styles["zadmin-aurora"]} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div className="relative mx-auto flex max-w-[1500px] items-center gap-2 px-3 py-3 lg:px-6">
          {/* زر القائمة — الجوال فقط (يفتح/يغلق القائمة الجانبية) */}
          <button
            type="button"
            onClick={onOpenNav}
            aria-label={navOpen ? "إغلاق قائمة الأقسام" : "فتح قائمة الأقسام"}
            aria-expanded={navOpen}
            aria-controls="zadmin-mobile-nav"
            className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} ${styles["zadmin-icon-btn"]} lg:hidden`}
          >
            {navOpen ? (
              <X className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            ) : (
              <Menu className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            )}
          </button>

          {/* اسم لوحة التحكم */}
          <div className="min-w-0 flex-1">
            <p className={`${styles["zadmin-title-display"]} truncate`}>
              {title}
            </p>
            <p className="hidden truncate text-[11px] text-[var(--z-text-subtle)] sm:block">
              {user.name} · {user.email}
            </p>
          </div>

          {/* أيقونة الإشعارات */}
          <NotificationBell userId={user.id} />

          {/* مبدّل الوضع الليلي */}
          <ThemeToggle />

          {/* أيقونة المتجر — العودة إلى واجهة المتجر */}
          <button
            type="button"
            onClick={onViewStore}
            aria-label="العودة إلى المتجر"
            title="العودة إلى المتجر"
            className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} ${styles["zadmin-icon-btn"]} group transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--z-accent)] hover:bg-[var(--z-accent)]/10 hover:text-[var(--z-accent-strong)]`}
          >
            <Store
              className="h-[18px] w-[18px] shrink-0 transition-transform duration-300 group-hover:scale-110"
              strokeWidth={2.2}
            />
          </button>

          {/* تسجيل الخروج */}
          <button
            type="button"
            onClick={onLogout}
            aria-label="تسجيل الخروج"
            title="تسجيل الخروج"
            className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} ${styles["zadmin-icon-btn"]} group transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--z-danger)] hover:bg-[var(--z-danger)]/10 hover:text-[var(--z-danger)]`}
          >
            <LogOut
              className="h-[18px] w-[18px] shrink-0 transition-transform duration-300 group-hover:scale-110"
              strokeWidth={2.2}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
