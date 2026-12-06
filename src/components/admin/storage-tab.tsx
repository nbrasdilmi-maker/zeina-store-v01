"use client";
import { fetchWithAuth } from "@/lib/api-client";
import { getAuthToken } from "@/lib/client-session";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileWarning,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Trash2,
  Video,
} from "lucide-react";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface StorageCandidate {
  id: string;
  url: string;
  name: string | null;
  kind: "IMAGE" | "VIDEO";
  size: number;
  sizeMB: number;
  ageDays: number;
  productId: string | null;
  productName: string | null;
  uploadedByName: string | null;
  reasons: string[];
  suggested: boolean;
}

interface StorageAudit {
  id: string;
  urls: string[];
  freedBytes: number;
  adminName: string | null;
  note: string | null;
  createdAt: string;
}

interface StorageData {
  usage: {
    files: number;
    count: number;
    totalMB: number;
    imagesMB: number;
    videosMB: number;
    quotaMB: number;
    percent: number;
  };
  threshold: number;
  alert: { level: string; message: string } | null;
  cleanup: {
    candidates: StorageCandidate[];
    totalCandidates: number;
    suggestedCount: number;
    reclaimableMB: number;
  };
  audits: StorageAudit[];
}

export function StorageTab() {
  const confirm = useConfirm();
  const [data, setData] = useState<StorageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [filter, setFilter] = useState<"all" | "suggested" | "image" | "video">(
    "all",
  );

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchWithAuth("/api/admin/storage");
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `الخادم أعاد ${res.status}`);
      }
      setData(await res.json());
    } catch (error: any) {
      toast.error("تعذّر تحميل التخزين", error?.message || "حدث خطأ أثناء التحميل");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const list = data?.cleanup.candidates || [];
    switch (filter) {
      case "suggested":
        return list.filter((c) => c.suggested);
      case "image":
        return list.filter((c) => c.kind === "IMAGE");
      case "video":
        return list.filter((c) => c.kind === "VIDEO");
      default:
        return list;
    }
  }, [data, filter]);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const confirmDelete = async () => {
    if (selected.length === 0) return;
    const ok = await confirm({
            title: `تأكيد حذف ${selected.length} عنصر`,
            description:
                "سيتم حذف الملفات نهائياً من التخزين، ولا يمكن التراجع عن هذه العملية.",
            confirmText: "حذف نهائي",
            variant: "danger",
        });
        if (!ok) return;

    try {
      setDeleting(true);
      const res = await fetchWithAuth("/api/admin/storage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetIds: selected, note: "حذف من لوحة التخزين" }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || `الخادم أعاد ${res.status}`);

      const skipped = Number(result.skippedProtected) || 0;
      toast.success(
        "تم الحذف",
        skipped > 0
          ? `تم حذف ${result.deleted ?? 0} ملف، وتخطّي ${skipped} ملفاً مرتبطاً بمنتج نشط`
          : `تم حذف ${result.deleted ?? 0} ملف`,
      );
      setSelected([]);
      load();
    } catch (error: any) {
      toast.error("تعذّر الحذف", error?.message || "حدث خطأ أثناء الحذف");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--z-accent)]" />
      </div>
    );
  }

  const usage = data?.usage;
  const percent = usage?.percent ?? 0;
  const threshold = data?.threshold ?? 80;
  const isCritical = percent >= threshold;

  return (
    <div className="space-y-6">
      {/* ===== تنبيه امتلاء المساحة ===== */}
      {data?.alert && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50/80 p-4 text-rose-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="text-sm font-bold">تنبيه مساحة التخزين</p>
            <p className="mt-1 text-sm">{data.alert.message}</p>
          </div>
        </div>
      )}

      {/* ===== بطاقات المساحة ===== */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--z-text-soft)]">
            <HardDrive className="h-4 w-4" />
            <span className="text-xs font-bold">المستخدم</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--z-primary)]">
            {usage?.totalMB ?? 0}
            <span className="mr-1 text-sm font-medium text-[var(--z-text-subtle)]">MB</span>
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--z-text-soft)]">
            <ImageIcon className="h-4 w-4" />
            <span className="text-xs font-bold">الصور</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--z-primary)]">
            {usage?.imagesMB ?? 0}
            <span className="mr-1 text-sm font-medium text-[var(--z-text-subtle)]">MB</span>
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--z-text-soft)]">
            <Video className="h-4 w-4" />
            <span className="text-xs font-bold">الفيديوهات</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--z-primary)]">
            {usage?.videosMB ?? 0}
            <span className="mr-1 text-sm font-medium text-[var(--z-text-subtle)]">MB</span>
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--z-text-soft)]">
            <Database className="h-4 w-4" />
            <span className="text-xs font-bold">عدد الملفات</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[var(--z-primary)]">
            {usage?.files ?? 0}
          </p>
        </div>
      </div>

      {/* ===== شريط نسبة الامتلاء ===== */}
      <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-[var(--z-primary)]">
            نسبة استهلاك مساحة الوسائط
          </span>
          <span
            className={`text-sm font-bold ${
              isCritical ? "text-rose-600" : "text-[var(--z-text-soft)]"
            }`}
          >
            {percent}% (حد التنبيه {threshold}%)
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--z-accent-soft)]">
          <div
            className={`h-full rounded-full transition-all ${
              isCritical
                ? "bg-gradient-to-l from-rose-500 to-rose-400"
                : "bg-gradient-to-l from-[var(--z-accent)] to-[var(--z-accent-strong)]"
            }`}
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
      </div>

      {/* ===== المرشّحات الذكية ===== */}
      <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-[var(--z-accent)]" />
            <h3 className="text-base font-bold text-[var(--z-primary)]">
              ملفات مرشّحة للحذف
            </h3>
            <Badge className="rounded-full bg-[var(--z-accent)]/10 text-[var(--z-text-soft)]">
              {data?.cleanup.totalCandidates ?? 0}
            </Badge>
          </div>
          <Button
            onClick={confirmDelete}
            disabled={selected.length === 0 || deleting}
            className="rounded-full bg-gradient-to-l from-rose-500 to-rose-400 px-5 py-2 text-sm font-bold text-[var(--z-on-accent)] disabled:opacity-50"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            حذف المحدد ({selected.length})
          </Button>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {[
            { key: "all", label: "الكل" },
            { key: "suggested", label: "مقترحة للحذف" },
            { key: "image", label: "صور" },
            { key: "video", label: "فيديوهات" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key as any)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                filter === item.key
                  ? "bg-[var(--z-primary)] text-[var(--z-on-accent)]"
                  : "bg-[var(--z-bg)] text-[var(--z-text-soft)] hover:bg-[var(--z-accent-soft)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--z-text-subtle)]">
            لا توجد ملفات مرشّحة حالياً — التخزين بحالة ممتازة ✨
          </p>
        ) : (
          <div className="space-y-2">
            {visible.map((item) => (
              <div
                key={item.id}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                  selected.includes(item.id)
                    ? "border-[var(--z-accent)] bg-[var(--z-bg)]"
                    : "border-[var(--z-surface-muted)] bg-[var(--z-surface)]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(item.id)}
                  onChange={() => toggle(item.id)}
                  className="h-4 w-4 shrink-0 accent-[var(--z-accent)]"
                />
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--z-bg)] text-[var(--z-accent)]">
                  {item.kind === "VIDEO" ? (
                    <Video className="h-4 w-4" />
                  ) : (
                    <ImageIcon className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--z-primary)]">
                    {item.name || item.url}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--z-text-subtle)]">
                    <span>{item.sizeMB} MB</span>
                    <span>•</span>
                    <span>{item.ageDays} يوم</span>
                    {item.productName && (
                      <>
                        <span>•</span>
                        <span>منتج: {item.productName}</span>
                      </>
                    )}
                  </p>
                  {item.reasons.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.reasons.map((reason) => (
                        <span
                          key={reason}
                          className="rounded-full bg-[var(--z-accent)]/10 px-2 py-0.5 text-[10px] font-bold text-[var(--z-text-soft)]"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {item.suggested && (
                  <Badge className="shrink-0 rounded-full bg-rose-500/10 text-[10px] text-rose-600">
                    مقترح
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ===== سجل التدقيق ===== */}
      <div className="rounded-2xl border border-[var(--z-surface-muted)] bg-[var(--z-surface)] p-4">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--z-accent)]" />
          <h3 className="text-base font-bold text-[var(--z-primary)]">سجل التدقيق</h3>
        </div>

        {(data?.audits ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--z-text-subtle)]">
            لا توجد عمليات حذف مسجّلة بعد
          </p>
        ) : (
          <div className="space-y-2">
            {data!.audits.map((audit) => (
              <div
                key={audit.id}
                className="flex items-start gap-3 rounded-xl border border-[var(--z-surface-muted)] bg-[var(--z-bg)]/60 p-3"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[var(--z-primary)]">
                    حذف {audit.urls.length} ملف · تحرير{" "}
                    {Math.round((audit.freedBytes / 1024 / 1024) * 10) / 10} MB
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--z-text-subtle)]">
                    بواسطة: {audit.adminName || "المسؤول"} ·{" "}
                    {new Date(audit.createdAt).toLocaleString("ar")}
                    {audit.note ? ` · ${audit.note}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
