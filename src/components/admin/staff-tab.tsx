"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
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
import { permissionLabel } from "@/lib/permissions";
import { PERMISSION_PAGES, getAllowedPages } from "@/lib/permission-pages";
import { useStaffPermissions } from "@/hooks/use-staff-permissions";
import styles from "./staff-tab.module.css";

export function StaffTab() {
  const toast = useLuxuryToast();
  const { staff, loading, error, reload } = useStaffPermissions();
  const [selectedUserId, setSelectedUserId] = useState("");
  const [granted, setGranted] = useState<string[]>([]);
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
    setGranted([...selectedUser.effectivePermissions]);
  }, [selectedUser]);

  const grantedSet = useMemo(() => new Set(granted), [granted]);
  const allowedPages = useMemo(() => getAllowedPages(granted), [granted]);
  const isAdminSelected = selectedUser?.role === "ADMIN";

  const toggle = (key: string, value: boolean) => {
    setGranted((current) => {
      const set = new Set(current);
      if (value) set.add(key);
      else set.delete(key);
      return [...set];
    });
  };

  const togglePage = (keys: string[], value: boolean) => {
    setGranted((current) => {
      const set = new Set(current);
      for (const key of keys) {
        if (value) set.add(key);
        else set.delete(key);
      }
      return [...set];
    });
  };

  const handleSave = async () => {
    if (!selectedUserId || isAdminSelected) return;
    setSaving(true);
    try {
      const response = await fetchWithAuth("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedUserId, permissions: granted }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر الحفظ");
      toast.success("تم الحفظ", "تم تحديث صلاحيات المساعد بنجاح");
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
              <label className={styles.fieldLabel} htmlFor="staff-user">المستخدم</label>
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

            {selectedUser && (
              <div className={styles.metaRow}>
                <span className={styles.metaChip}>الهوية: <strong>{roleLabel(selectedUser.role)}</strong></span>
                <span className={styles.metaChip}>الحالة: <strong>{selectedUser.isActive ? "نشط" : "معطّل"}</strong></span>
              </div>
            )}
          </div>

          <div className={styles.summaryBox}>
            <h3 className={styles.summaryTitle}>الصلاحية الفعلية</h3>
            <p className={styles.summaryCount}>
              {granted.length} عملية ممنوحة · {allowedPages.length} صفحة تظهر له
            </p>
            <div className={styles.summaryList}>
              {allowedPages.length === 0 ? (
                <span className={styles.summaryEmpty}>لا توجد صفحات ممنوحة بعد.</span>
              ) : (
                allowedPages.map((page) => (
                  <span key={page} className={styles.summaryBadge}>
                    {PERMISSION_PAGES.find((p) => p.id === page)?.label ?? page}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className={styles.saveRow}>
            <span className={styles.hint}>احفظ بعد الاختيار — يُطبَّق فوراً على كل الجلسات.</span>
            <Button onClick={handleSave} disabled={saving || !selectedUserId || isAdminSelected} className="min-h-11">
              {saving ? "جارٍ الحفظ…" : "حفظ الصلاحيات"}
            </Button>
          </div>
        </section>
      </aside>

      <main className={styles.main}>
        <section className={styles.panel}>
          <header className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>صلاحيات الصفحات</h2>
            <span className={styles.hint}>اختر العمليات المسموحة لكل صفحة</span>
          </header>
          <div className={styles.panelBody}>
            {!selectedUser ? (
              <div className={styles.empty}>{error ?? "اختر مستخدماً لعرض صلاحياته."}</div>
            ) : isAdminSelected ? (
              <div className={styles.empty}>الأدمن يملك جميع الصلاحيات مطلقاً، ولا يمكن تعديلها.</div>
            ) : (
              <div className="space-y-4">
                {PERMISSION_PAGES.filter((p) => !p.frozen && !p.hidden && !p.adminOnly).map((page) => {
                  const allGranted = page.operations.every((key) => grantedSet.has(key));
                  return (
                    <details key={page.id} className={styles.group}>
                      <summary className={styles.groupSummary}>
                        <span>{page.label}</span>
                        <span className={styles.groupCount}>
                          {page.operations.filter((key) => grantedSet.has(key)).length} / {page.operations.length}
                        </span>
                      </summary>
                      <div className={styles.groupBody}>
                        <div className="mb-3 flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => togglePage(page.operations, true)}
                          >
                            منح الصفحة كاملة
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => togglePage(page.operations, false)}
                          >
                            إلغاء الكل
                          </Button>
                        </div>
                        {page.operations.map((key) => (
                          <label key={key} className={styles.permissionRow}>
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[var(--z-accent)]"
                              checked={grantedSet.has(key)}
                              onChange={(event) => toggle(key, event.target.checked)}
                            />
                            <span>
                              <span className={styles.permissionName}>{permissionLabel(key)}</span>
                              <span className={styles.permissionDesc} dir="ltr">{key}</span>
                            </span>
                          </label>
                        ))}
                        {allGranted && (
                          <p className={styles.hint}>هذه الصفحة ممنوحة بالكامل للمساعد.</p>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
