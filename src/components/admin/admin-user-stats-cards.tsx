"use client";

import { Store, Truck, UserCog, Users } from "lucide-react";
import themeStyles from "./admin-theme.module.css";
import { MERCHANT_ROLE_FROZEN } from "@/lib/role-freeze";

interface AdminUserStatsCardsProps {
  users?: {
    customers?: number;
    merchants?: number;
    captains?: number;
    agents?: number;
  };
  onSelect: (role: string) => void;
}

export function AdminUserStatsCards({
  users,
  onSelect,
}: AdminUserStatsCardsProps) {
  const cards = [
    {
      role: "CUSTOMER",
      label: "العملاء",
      value: users?.customers ?? 0,
      icon: Users,
      disabled: false,
    },
    {
      role: "MERCHANT",
      label: "التجار",
      value: users?.merchants ?? 0,
      icon: Store,
      disabled: MERCHANT_ROLE_FROZEN,
    },
    {
      role: "DELIVERY_AGENT",
      label: "الكباتن",
      value: users?.captains ?? 0,
      icon: Truck,
      disabled: false,
    },
    {
      role: "AGENT",
      label: "المساعدون",
      value: users?.agents ?? 0,
      icon: UserCog,
      disabled: false,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.role}
            type="button"
            disabled={card.disabled}
            onClick={() => onSelect(card.role)}
            aria-label={`عرض ${card.label}`}
            className={`rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 text-right shadow-[var(--z-shadow-sm)] transition hover:border-[var(--z-border-gold)] hover:shadow-[var(--z-shadow-md)] disabled:cursor-not-allowed disabled:opacity-60 ${themeStyles["zadmin-focus"] ?? ""}`}
          >
            <div className="mb-2 flex items-center justify-between">
              <Icon className="h-5 w-5 text-[var(--z-accent)]" aria-hidden="true" />
              {card.disabled && (
                <span className="rounded-full bg-[var(--z-surface-muted)] px-2 py-0.5 text-[10px] text-[var(--z-text-muted)]">
                  مجمّد
                </span>
              )}
            </div>
            <p className="text-2xl font-bold text-[var(--z-primary)]">
              {card.value.toLocaleString("ar-YE")}
            </p>
            <p className="text-xs text-[var(--z-text-muted)]">{card.label}</p>
          </button>
        );
      })}
    </div>
  );
}
