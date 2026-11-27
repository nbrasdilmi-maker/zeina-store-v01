"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import { fetchWithAuth } from "@/lib/api-client";
import { roleLabel } from "@/lib/role-labels";
import {
  PERMISSION_CATALOG,
  PERMISSION_GROUPS,
  permissionLabel,
} from "@/lib/permissions";
import { useStaffPermissions } from "@/hooks/use-staff-permissions";
import styles from "./staff-tab.module.css";

type OverrideValue = "inherit" | "allow" | "deny";

const OPTIONS: Array<{ value: OverrideValue; label: string; className: string }> = [
  { value: "inherit", label: "وراثة", className: "" },
  { value: "allow", label: "سماح", className: styles.segmentAllow },
  { value: "deny", label: "منع", className: styles.segmentDeny },
];

export function StaffTab() {
  const toast = useLuxuryToast();
  const { roles, staff, loading, error, reload } = useStaffPermissions();
  const [selectedUserId, setSelectedUserId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [overrides, setOverrides] = useState<Record<string, OverrideValue>>({});
  const [userSearch, setUserSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedUser = useMemo(
    () => staff.find((member) => member.id === selectedUserId) ?? null,
    [staff, selectedUserId],
  );

  const visibleUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    if (!term) return staff;
    return staff.filter(
      (member) =>
        member.name.toLowerCase().includes(term) ||
        member.email.toLowerCase().includes(term),
    );
  }, [staff, userSearch]);

  useEffect(() => {
    if (!selectedUserId && staff.length > 0) setSelectedUserId(staff[0].id);
  }, [staff, selectedUserId]);

  useEffect(() => {
    if (!selectedUser) return;
    setRoleId(selectedUser.functionalRoleId ?? "");
    const next: Record<string, OverrideValue> = {};
    for (const override of selectedUser.overrides) {
      next[override.permissionKey] = override.value;
    }
    setOverrides(next);
  }, [selectedUser]);

  const selectedRole = roles.find((role) => role.id === roleId) ?? null;

  const effectivePermissions = useMemo(() => {
    const effective = new Set(selectedRole?.permissions ?? []);
    for (const [key, value] of Object.entries(overrides)) {
      if (value === "allow") effective.add(key);
      if (value === "deny") effective.delete(key);
    }
    return [...effective].sort((a, b) =>
      permissionLabel(a).localeCompare(permissionLabel(b), "ar"),
    );
  }, [selectedRole, overrides]);

  const grouped = PERMISSION_GROUPS.map((group) => ({
    group,
    items: PERMISSION_CATALOG.filter((permission) => permission.group === group),
  })).filter((section) => section.items.length > 0);

  const overrideCount = Object.keys(overrides).length;

  const setOverride = (key: string, value: OverrideValue) => {
    setOverrides((current) => {
      const next = { ...current };
      if (value === "inherit") delete next[key];
      else next[key] = value;
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      const response = await fetchWithAuth("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUserId,
          roleId: roleId || null,
          overrides: Object.entries(overrides)
            .filter(([, value]) => value !== "inherit")
            .map(([permissionKey, value]) => ({ permissionKey, value })),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر الحفظ");
      toast.success("تم الحفظ", "تم تحديث الدور والصلاحيات بنجاح");
      await reload();
    } catch (err) {
      toast.error("خطأ", err instanceof Error ? err.message : "تعذّر الحفظ");
    } finally {
      setSaving(false);
    }
  };

  if (loading && staff.length === 0) {
    return (
      <div className={styles.page} aria-busy="true">
        <div className={styles.panel}>
          <div className={styles.panelBody}>
            <div className={`${styles.skeletonBlock} h-10 w-full`} />
            <div className={`${styles.skeletonBlock} mt-3 h-10 w-full`} />
            <div className={`${styles.skeletonBlock} mt-3 h-24 w-full`} />
          </div>
        </div>
        <div className={styles.panel}>
          <div className={styles.panelBody}>
            {[0, 1, 2].map((item) => (
              <div key={item} className={`${styles.skeletonBlock} mb-3 h-16 w-full`} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <aside className={styles.side}>
        <section className={styles.panel}>
          <header className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>اختيار الموظف</h2>
            <ShieldCheck className="h-4 w-4 text-[var(--z-accent)]" aria-hidden="true" />
          </header>
          <div className={styles.panelBody}>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="staff-user">
                المستخدم
              </label>
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger id="staff-user" className="h-11">
                  <SelectValue placeholder="اختر مستخدماً" />
                </SelectTrigger>
                <SelectContent>
                  {visibleUsers.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name} — {member.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--z-text-subtle)]" aria-hidden="true" />
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="تصفية المستخدمين…"
                  aria-label="تصفية المستخدمين"
                  className="h-9 w-full rounded-lg border border-[var(--z-border)] bg-[var(--z-surface)] pr-8 pl-3 text-xs text-[var(--z-text)] outline-none transition focus:border-[var(--z-accent)]"
                />
              </div>
            </div>

            <div className={`${styles.field} mt-3`}>
              <label className={styles.fieldLabel} htmlFor="staff-role">
                الدور الوظيفي
              </label>
              <Select
                value={roleId || "none"}
                onValueChange={(value) => setRoleId(value === "none" ? "" : value)}
              >
                <SelectTrigger id="staff-role" className="h-11">
                  <SelectValue placeholder="بدون دور" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون دور وظيفي</SelectItem>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.nameAr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!roleId && (
              <p className={`${styles.warning} mt-3`}>
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                الاستثناءات الفردية لا تعمل وحدها؛ اختر دوراً وظيفياً نشطاً أولاً.
              </p>
            )}

            {selectedUser && (
              <div className={styles.metaRow}>
                <span className={styles.metaChip}>
                  الهوية: <strong>{roleLabel(selectedUser.role)}</strong>
                </span>
                <span className={styles.metaChip}>
                  الحالة: <strong>{selectedUser.isActive ? "نشط" : "معطّل"}</strong>
                </span>
              </div>
            )}
          </div>

          <div className={styles.summaryBox}>
            <h3 className={styles.summaryTitle}>الصلاحية الفعلية</h3>
            <p className={styles.summaryCount}>
              {effectivePermissions.length} صلاحية نشطة · {overrideCount} استثناء فردي
            </p>
            <div className={styles.summaryList}>
              {effectivePermissions.length === 0 ? (
                <span className={styles.summaryEmpty}>لا توجد صلاحيات مفعّلة.</span>
              ) : (
                effectivePermissions.map((key) => (
                  <span key={key} className={styles.summaryBadge}>
                    {permissionLabel(key)}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className={styles.saveRow}>
            <span className={styles.hint}>يُطبَّق فور الحفظ على كل الجلسات.</span>
            <Button onClick={handleSave} disabled={saving || !selectedUserId} className="min-h-11">
              {saving ? "جارٍ الحفظ…" : "حفظ الصلاحيات"}
            </Button>
          </div>
        </section>
      </aside>

      <main className={styles.main}>
        <section className={styles.panel}>
          <header className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>مصفوفة الصلاحيات</h2>
            <span className={styles.hint}>اختر لكل صلاحية: وراثة / سماح / منع</span>
          </header>
          <div className={styles.panelBody}>
            {!selectedUser ? (
              <div className={styles.empty}>
                {error ?? "اختر مستخدماً لعرض صلاحياته."}
              </div>
            ) : (
              grouped.map((section, index) => (
                <details key={section.group} className={styles.group} open={index === 0}>
                  <summary className={styles.groupSummary}>
                    <span>{section.group}</span>
                    <span className={styles.groupCount}>
                      {section.items.length} صلاحية
                      <ChevronDown className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className={styles.groupBody}>
                    {section.items.map((permission) => {
                      const current = overrides[permission.key] ?? "inherit";
                      return (
                        <div key={permission.key} className={styles.permissionRow}>
                          <div>
                            <p className={styles.permissionName}>{permission.label}</p>
                            <p className={styles.permissionDesc}>{permission.description}</p>
                          </div>
                          <div
                            className={styles.segmented}
                            role="group"
                            aria-label={`إعداد صلاحية ${permission.label}`}
                          >
                            {OPTIONS.map((option) => (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() => setOverride(permission.key, option.value)}
                                aria-pressed={current === option.value}
                                className={`${styles.segment} ${option.className}`}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </details>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
