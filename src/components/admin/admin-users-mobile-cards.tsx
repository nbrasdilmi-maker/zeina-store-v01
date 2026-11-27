"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  CheckCircle,
  Eye,
  RefreshCw,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import type { UserRow } from "@/hooks/use-users-query";

interface AdminUsersMobileCardsProps {
  users: UserRow[];
  formatDate: (date: string) => string;
  renderRoleBadge: (role: string) => ReactNode;
  onView: (user: UserRow) => void;
  onResetPassword: (email: string) => void;
  onPromote: (userId: string) => void;
  onDemote: (userId: string) => void;
  onToggleStatus: (userId: string, isActive: boolean) => void;
}

export function AdminUsersMobileCards({
  users,
  formatDate,
  renderRoleBadge,
  onView,
  onResetPassword,
  onPromote,
  onDemote,
  onToggleStatus,
}: AdminUsersMobileCardsProps) {
  return (
    <div className="space-y-3">
      {users.map((user) => (
        <div
          key={user.id}
          className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 shadow-[var(--z-shadow-sm)]"
        >
          <div className="flex items-center gap-3">
            <Avatar>
              <AvatarFallback className="bg-[var(--z-accent)] text-[var(--z-on-accent)]">
                {user.name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-[var(--z-primary)]">{user.name}</p>
              <p className="truncate text-xs text-[var(--z-text-muted)]" dir="ltr">
                {user.email}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {renderRoleBadge(user.role)}
            {user.isVerified ? (
              <Badge className="bg-[var(--z-success)] text-white">موثق</Badge>
            ) : (
              <Badge className="bg-[var(--z-text-subtle)]">غير موثق</Badge>
            )}
            <span className="text-xs text-[var(--z-text-muted)]" dir="ltr">
              {user.phone}
            </span>
          </div>

          <p className="mt-2 text-xs text-[var(--z-text-muted)]">
            تسجيل: {formatDate(user.createdAt)}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="icon"
              variant="ghost"
              aria-label={`عرض ${user.name}`}
              onClick={() => onView(user)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label={`إعادة تعيين كلمة مرور ${user.name}`}
              onClick={() => onResetPassword(user.email)}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            {user.role === "CUSTOMER" && (
              <Button
                size="icon"
                variant="outline"
                aria-label={`ترقية ${user.name} إلى مساعد`}
                onClick={() => onPromote(user.id)}
              >
                <UserPlus className="h-4 w-4" />
              </Button>
            )}
            {user.role === "AGENT" && (
              <Button
                size="icon"
                variant="outline"
                aria-label={`تحويل ${user.name} إلى عميل`}
                onClick={() => onDemote(user.id)}
              >
                <UserCheck className="h-4 w-4" />
              </Button>
            )}
            <Button
              size="icon"
              variant={user.isActive ? "destructive" : "default"}
              aria-label={user.isActive ? `تعطيل ${user.name}` : `تفعيل ${user.name}`}
              onClick={() => onToggleStatus(user.id, !user.isActive)}
            >
              {user.isActive ? (
                <XCircle className="h-4 w-4" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
