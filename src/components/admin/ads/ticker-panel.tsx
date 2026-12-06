"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { fetchWithAuth } from "@/lib/api-client";
import {
  TickerTargetPicker,
  isTickerTargetType,
  type TickerTargetType,
} from "./ticker-target-picker";
import styles from "./ads-manager.module.css";

interface TickerEntry {
  id: string;
  text: string;
  targetType: string | null;
  targetId: string | null;
  isActive: boolean;
  order: number;
}

export function TickerPanel({
  entries,
  onRefresh,
}: {
  entries: TickerEntry[];
  onRefresh: () => Promise<void> | void;
}) {
  const confirm = useConfirm();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TickerEntry | null>(null);
  const [text, setText] = useState("");
  const [targetType, setTargetType] = useState<TickerTargetType>("NONE");
  const [targetId, setTargetId] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const open = (entry: TickerEntry | null) => {
    setEditing(entry);
    setText(entry?.text || "");
    const rawType = entry?.targetType ?? "NONE";
    setTargetType(isTickerTargetType(rawType) ? rawType : "NONE");
    setTargetId(entry?.targetId || "");
    setDialogOpen(true);
  };

  const changeTargetType = (next: TickerTargetType) => {
    setTargetType(next);
    // معرّف المنتج لا يصلح كقسم أو إعلان — نبدأ الاختيار من جديد.
    setTargetId("");
  };

  const save = async () => {
    if (text.trim().length < 2) {
      toast.error("نص مطلوب", "اكتب جملة قصيرة تظهر في الشريط");
      return;
    }

    const trimmedTarget = targetId.trim();
    if (targetType === "URL") {
      if (!trimmedTarget) {
        toast.error("رابط مطلوب", "اكتب رابطاً يبدأ بـ https:// أو http://");
        return;
      }
      try {
        const parsed = new URL(trimmedTarget);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("unsupported protocol");
        }
      } catch {
        toast.error("رابط غير صالح", "ابدأ الرابط بـ https:// أو http://");
        return;
      }
    } else if (targetType !== "NONE" && !trimmedTarget) {
      toast.error(
        "اختر عنصراً",
        "حدّد المنتج أو القسم أو الإعلان الذي يفتحه النص",
      );
      return;
    }

    setSaving(true);
    try {
      const response = await fetchWithAuth(
        editing ? `/api/news-ticker/${editing.id}` : "/api/news-ticker",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: text.trim(),
            targetType,
            targetId:
              targetType === "NONE" ? null : trimmedTarget || null,
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ");
        return;
      }
      toast.success("تم", editing ? "تم تحديث الشريط" : "تمت إضافة النص");
      setDialogOpen(false);
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (entry: TickerEntry) => {
    setBusyId(entry.id);
    try {
      const response = await fetchWithAuth(`/api/news-ticker/${entry.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !entry.isActive }),
      });
      if (!response.ok) return toast.error("تعذّر التحديث");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (entry: TickerEntry) => {
    const confirmed = await confirm({
      title: "حذف نص الشريط",
      description: "سيختفي النص من المتجر فوراً.",
      confirmText: "حذف",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusyId(entry.id);
    try {
      const response = await fetchWithAuth(`/api/news-ticker/${entry.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const retry = response.headers.get("Retry-After");
        return toast.error(
          "تعذّر الحذف",
          retry
            ? `${data.error || "تم تجاوز حد الطلبات"} — أعد المحاولة بعد ${retry} ثانية`
            : data.error || `الخادم أعاد ${response.status}`,
        );
      }
      toast.success("تم", "تم حذف النص");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          شريط الإعلانات
          <span className={styles.panelCount}>{entries.length}</span>
        </div>
        <Button className={styles.primaryBtn} onClick={() => open(null)}>
          <Plus className="ml-2 h-4 w-4" />
          نص جديد
        </Button>
      </div>
      <p className={styles.hint}>
        اكتب رسالة قصيرة واربطها بمنتج أو قسم أو إعلان أو رابط خارجي. تظهر في
        المتجر كشريط متحرك أنيق تحت الهيرو.
      </p>

      {entries.length === 0 ? (
        <div className={styles.empty}>لا توجد نصوص في الشريط بعد.</div>
      ) : (
        <div style={{ display: "grid", gap: "0.6rem", marginTop: "0.8rem" }}>
          {entries.map((entry) => (
            <div key={entry.id} className={styles.card} style={{ padding: "0.8rem" }}>
              <div className={styles.actions} style={{ marginTop: 0, justifyContent: "space-between" }}>
                <span className={styles.cardTitle}>{entry.text}</span>
                <div className={styles.actions} style={{ marginTop: 0 }}>
                  <button type="button" className={styles.iconBtn} onClick={() => void toggle(entry)} disabled={busyId === entry.id} aria-label="تفعيل أو إيقاف">
                    {entry.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button type="button" className={styles.iconBtn} onClick={() => open(entry)} aria-label="تعديل">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={() => void remove(entry)} aria-label="حذف">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && setDialogOpen(false)}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.panelTitle}>
              {editing ? "تعديل نص الشريط" : "نص جديد للشريط"}
            </DialogTitle>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label} htmlFor="ticker-text">
                النص المعروض
              </Label>
              <textarea
                id="ticker-text"
                className={styles.textarea}
                value={text}
                maxLength={500}
                onChange={(event) => setText(event.target.value)}
              />
              <p className={styles.hint}>{text.length} من 500 حرف</p>
            </div>

            <div className={styles.field}>
              <Label className={styles.label} htmlFor="ticker-target-type">
                عند النقر يوجه إلى
              </Label>
              <select
                id="ticker-target-type"
                className={styles.select}
                value={targetType}
                onChange={(event) => {
                  const next = event.target.value;
                  if (isTickerTargetType(next)) changeTargetType(next);
                }}
              >
                <option value="NONE">بدون رابط</option>
                <option value="PRODUCT">منتج</option>
                <option value="CATEGORY">قسم</option>
                <option value="AD">إعلان</option>
                <option value="URL">رابط خارجي</option>
              </select>
            </div>

            {targetType === "URL" && (
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <Label className={styles.label} htmlFor="ticker-target-url">
                  الرابط الخارجي
                </Label>
                <Input
                  id="ticker-target-url"
                  className={styles.input}
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                  placeholder="https://example.com"
                  dir="ltr"
                  inputMode="url"
                  autoComplete="url"
                />
                <p className={styles.hint}>
                  ابدأ الرابط بـ https:// أو http:// — سيُفتح عند النقر على
                  النص.
                </p>
              </div>
            )}

            {targetType !== "NONE" && targetType !== "URL" && (
              <TickerTargetPicker
                key={targetType}
                targetType={targetType}
                targetId={targetId}
                onChange={setTargetId}
              />
            )}
          </div>
          <div className={styles.actions}>
            <Button
              type="button"
              className={styles.primaryBtn}
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? (
                <Loader2
                  className="ml-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
