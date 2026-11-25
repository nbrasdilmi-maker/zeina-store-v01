"use client";

import Link from "next/link";
import {
  Boxes,
  ClipboardList,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  Store,
  Tags,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import styles from "./admin-theme.module.css";

export interface AdminNavEntry {
  id: string;
  label: string;
  icon: LucideIcon;
}

export interface AdminNavGroup {
  title: string;
  items: AdminNavEntry[];
}

/** مجموعات التنقّل — تُرتّب الأقسام حسب طبيعة العمل */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    title: "الرئيسية",
    items: [{ id: "overview", label: "نظرة عامة", icon: LayoutDashboard }],
  },
  {
    title: "المبيعات",
    items: [
      { id: "orders", label: "الطلبات", icon: ClipboardList },
      { id: "users", label: "المستخدمون", icon: Users },
      { id: "merchants", label: "التجار", icon: Store },
    ],
  },
  {
    title: "الكتالوج",
    items: [
      { id: "products", label: "المنتجات", icon: Package },
      { id: "categories", label: "التصنيفات", icon: Tags },
      { id: "shipping", label: "المحافظات", icon: Truck },
    ],
  },
  {
    title: "النظام",
    items: [
      { id: "ads", label: "الإعلانات", icon: Megaphone },
      { id: "storage", label: "التخزين", icon: HardDrive },
    ],
  },
];

export interface AdminNavProps {
  activeTab: string;
  onSelect: (tabId: string) => void;
  /** الانتقال إلى واجهة المتجر */
  onViewStore?: () => void;
  variant?: "sidebar" | "sheet";
  onNavigate?: () => void;
}

/** قائمة التنقّل بالأيقونات (مشتركة بين سطح المكتب والجوال) */
export function AdminNav({
  activeTab,
  onSelect,
  onViewStore,
  variant = "sidebar",
  onNavigate,
}: AdminNavProps) {
  return (
    <nav
      className="space-y-1"
      aria-label="أقسام لوحة الإدارة"
      data-variant={variant}
    >
      {ADMIN_NAV_GROUPS.map((group) => (
        <div key={group.title} className="mb-1">
          <p className={styles["zadmin-nav-group"]}>{group.title}</p>
          {group.items.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onNavigate?.();
                }}
                aria-current={isActive ? "page" : undefined}
                className={`${styles["zadmin-nav-item"]} ${styles["zadmin-focus"]} ${
                  isActive ? styles["zadmin-nav-item-active"] : ""
                }`}
              >
                <span
                  className={`${styles["zadmin-nav-icon"]} ${
                    isActive ? styles["zadmin-nav-icon-active"] : ""
                  }`}
                  aria-hidden="true"
                >
                  <item.icon className="h-[18px] w-[18px]" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}

      <div className="mt-4 space-y-2 border-t border-[var(--z-border)] pt-4">
        <button
          type="button"
          onClick={onViewStore}
          className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} w-full`}
        >
          <Store className="h-4 w-4" />
          المتجر
        </button>
      </div>
    </nav>
  );
}

/** عناصر إضافية للوحة الجانبية (معلومات مختصرة) */
export function AdminNavSummary({
  productCount,
  orderCount,
}: {
  productCount: number;
  orderCount: number;
}) {
  const items = [
    { label: "المنتجات", value: productCount, icon: Boxes },
    { label: "الطلبات", value: orderCount, icon: ClipboardList },
  ];

  return (
    <div className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-3">
      <ul className="space-y-2 text-xs">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            <item.icon
              className="h-3.5 w-3.5 text-[var(--z-accent-strong)]"
              aria-hidden="true"
            />
            <span className="flex-1 text-[var(--z-text-muted)]">
              {item.label}
            </span>
            <span className="font-bold text-[var(--z-primary)]">
              {new Intl.NumberFormat("ar-YE").format(item.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
