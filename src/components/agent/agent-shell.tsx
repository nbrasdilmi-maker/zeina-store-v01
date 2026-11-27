"use client";

import Link from "next/link";
import { Home, LogOut, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { ThemeToggle } from "@/components/admin/admin-theme-toggle";
import { NotificationBell } from "@/components/layout/notification-bell";
import { roleLabel } from "@/lib/role-labels";
import styles from "./agent-shell.module.css";

interface AgentDashboardHeaderProps {
  userId: string;
  userName: string;
  onViewStore?: () => void;
  onOpenDeliveryDialog: () => void;
  onLogout: () => void;
}

export function AgentDashboardHeader({
  userId,
  userName,
  onViewStore,
  onOpenDeliveryDialog,
  onLogout,
}: AgentDashboardHeaderProps) {
  return (
    <header className={styles.header}>
      <div className="container mx-auto px-4">
        <div className={styles.headerInner}>
          <div className={styles.brand}>
            <Link href="/products" aria-label="زينة — الصفحة الرئيسية">
              <OptimizedImage
                src="/zeina-logo-header.webp"
                alt="زينة"
                width={600}
                height={200}
                sizes="120px"
                loading="eager"
                className={styles.brandImg}
              />
            </Link>
            <span className={styles.roleBadge}>{roleLabel("AGENT")}</span>
          </div>

          <div className={styles.actions}>
            {onViewStore && (
              <Button
                variant="outline"
                size="sm"
                onClick={onViewStore}
                className={`${styles.hideMobile} ${styles.outlineBtn} gap-2 px-3`}
              >
                <Home className="h-4 w-4" />
                المتجر
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenDeliveryDialog}
              className={`${styles.hideMobile} ${styles.outlineBtn} gap-2 px-3`}
            >
              <MapPin className="h-4 w-4" />
              رسوم التوصيل
            </Button>

            <ThemeToggle className={styles.iconBtn} />
            <NotificationBell userId={userId} />

            <div className="flex items-center gap-2">
              <Avatar className={styles.avatar}>
                <AvatarFallback className="bg-[var(--z-accent)] text-[var(--z-on-cta)]">
                  {userName.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className={styles.userMeta}>
                <p className={styles.userName}>{userName}</p>
                <p className={styles.userRole}>{roleLabel("AGENT")}</p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon"
              onClick={onLogout}
              className={styles.iconBtn}
              aria-label="تسجيل الخروج"
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
