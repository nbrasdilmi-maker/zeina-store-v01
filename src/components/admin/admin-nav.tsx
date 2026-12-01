"use client";

import Link from "next/link";
import {
  Boxes,
  ClipboardList,
  FileClock,
  HardDrive,
  LayoutDashboard,
  Megaphone,
  Settings2,
  ShieldCheck,
  Store,
  Truck,
  Users,
  Wallet,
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
    title: "المالية والتقارير",
    items: [{ id: "accounting", label: "المحاسبة", icon: Wallet }],
  },
  {
    title: "المبيعات",
    items: [
      { id: "orders", label: "الطلبات", icon: ClipboardList },
      { id: "users", label: "المستخدمون", icon: Users },
    ],
  },
  {
    title: "الكتالوج",
    items: [
      { id: "catalog", label: "الكتالوج", icon: Boxes },
      { id: "ads", label: "الإعلانات", icon: Megaphone },
      { id: "shipping", label: "المحافظات والتوصيل", icon: Truck },
      { id: "staff", label: "الصلاحيات والأدوار", icon: ShieldCheck },
    ],
  },
  {
    title: "النظام",
    items: [
      { id: "storage", label: "التخزين", icon: HardDrive },
      { id: "merchants", label: "التجار", icon: Store },
      { id: "audit", label: "سجل التدقيق", icon: FileClock },
      { id: "settings", label: "الإعدادات", icon: Settings2 },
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
  /** عند توفيره، تُعرض العناصر المسموحة فقط (لموظفي المحافظات). */
  allowedTabs?: string[];
}

/** قائمة التنقّل بالأيقونات (مشتركة بين سطح المكتب والجوال) */
export function AdminNav({
  activeTab,
  onSelect,
  onViewStore,
  variant = "sidebar",
  onNavigate,
  allowedTabs,
}: AdminNavProps) {
  const groups = allowedTabs
    ? ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => allowedTabs.includes(item.id)),
      })).filter((group) => group.items.length > 0)
    : ADMIN_NAV_GROUPS;

  return (
    <nav
      className="space-y-1"
      aria-label="أقسام لوحة الإدارة"
      data-variant={variant}
    >
      {groups.map((group) => (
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
