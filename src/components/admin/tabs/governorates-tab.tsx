"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Eye,
  EyeOff,
  Layers3,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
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
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import type { GovernorateCapabilities } from "@/lib/governorate-access";
import styles from "./governorates-tab.module.css";

export interface GovernorateItem {
  id: string;
  name: string;
  nameAr: string;
  deliveryFee: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  _count?: { orders: number };
}

interface GovernoratesTabProps {
  governorates: GovernorateItem[];
  capabilities: GovernorateCapabilities;
  isLoading?: boolean;
  onRefresh: () => Promise<void> | void;
}

type Filter = "all" | "active" | "hidden";
type FormState = { name: string; nameAr: string; deliveryFee: string };

const EMPTY_FORM: FormState = { name: "", nameAr: "", deliveryFee: "" };

const formatFee = (fee: number) =>
  fee === 0 ? "توصيل مجاني" : `${fee.toLocaleString("ar-YE")} ر.ي`;

function readError(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data) {
    const value = (data as { error?: unknown }).error;
    return typeof value === "string" && value.trim() ? value : fallback;
  }
  return fallback;
}

export function GovernoratesTab({
  governorates,
  capabilities,
  isLoading = false,
  onRefresh,
}: GovernoratesTabProps) {
  const confirm = useConfirm();
  const reduceMotion = useReducedMotion();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<GovernorateItem | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // ⚡ إشتراك دائم في قناة المتجر: أي تعديل على المحافظات ينعكس فوراً،
  // مع فحص احتياطي كل 45 ثانية يضمن بقاء البيانات محدثة حتى لو فُقد الاتصال.
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const unsubscribe = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      () => {
        void refreshRef.current();
      },
    );
    const interval = window.setInterval(() => {
      void refreshRef.current();
    }, 45_000);

    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, []);

  const activeCount = governorates.filter((gov) => gov.isActive).length;
  const hiddenCount = governorates.length - activeCount;
  const averageFee =
    activeCount === 0
      ? 0
      : Math.round(
          governorates
            .filter((gov) => gov.isActive)
            .reduce((sum, gov) => sum + gov.deliveryFee, 0) / activeCount,
        );

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return governorates.filter((gov) => {
      if (filter === "active" && !gov.isActive) return false;
      if (filter === "hidden" && gov.isActive) return false;
      if (!normalized) return true;
      return (
        gov.nameAr.includes(search.trim()) ||
        gov.name.toLowerCase().includes(normalized)
      );
    });
  }, [governorates, filter, search]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (gov: GovernorateItem) => {
    setEditing(gov);
    setForm({
      name: gov.name,
      nameAr: gov.nameAr,
      deliveryFee: String(gov.deliveryFee),
    });
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    const nameAr = form.nameAr.trim();
    const deliveryFee = Number(form.deliveryFee);

    if (!name || !nameAr || !Number.isFinite(deliveryFee) || deliveryFee < 0) {
      toast.error("بيانات ناقصة", "أدخل الاسمين ورسوم توصيل صحيحة (صفر للمجاني)");
      return;
    }

    setSaving(true);
    try {
      const response = await fetchWithAuth(
        editing ? `/api/governorates/${editing.id}` : "/api/governorates",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, nameAr, deliveryFee }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر الحفظ", readError(data, "حدث خطأ غير متوقع"));
        return;
      }

      toast.success("تم", editing ? "تم تحديث المحافظة" : "تمت إضافة المحافظة");
      closeDialog();
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (gov: GovernorateItem) => {
    if (busyId) return;
    setBusyId(gov.id);
    try {
      const response = await fetchWithAuth(`/api/governorates/${gov.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !gov.isActive }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر التحديث", readError(data, "حدث خطأ غير متوقع"));
        return;
      }
      toast.success(
        "تم",
        gov.isActive
          ? `أُخفيت «${gov.nameAr}» من قائمة الدفع`
          : `ظهرت «${gov.nameAr}» في قائمة الدفع`,
      );
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (gov: GovernorateItem) => {
    const linkedOrders = gov._count?.orders ?? 0;
    const confirmed = await confirm({
      title: `حذف محافظة «${gov.nameAr}»`,
      description:
        linkedOrders > 0
          ? `ترتبط هذه المحافظة بـ ${linkedOrders} طلب. سيتم إيقافها وإخفاؤها من الدفع فقط، وتبقى بيانات الطلبات السابقة سليمة.`
          : "ستُحذف المحافظة نهائياً لأنها غير مرتبطة بأي طلب.",
      confirmText: linkedOrders > 0 ? "إيقاف المحافظة" : "حذف المحافظة",
      variant: "danger",
    });
    if (!confirmed) return;

    setBusyId(gov.id);
    try {
      const response = await fetchWithAuth(`/api/governorates/${gov.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر الحذف", readError(data, "حدث خطأ غير متوقع"));
        return;
      }
      toast.success(
        "تم",
        data.outcome === "deactivated"
          ? "تم إيقاف المحافظة مع الحفاظ على طلباتها"
          : "تم حذف المحافظة",
      );
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    } finally {
      setBusyId(null);
    }
  };

  const stats = [
    {
      label: "إجمالي المحافظات",
      value: governorates.length,
      hint: "مُعدّة للاستخدام في التوصيل",
      icon: Layers3,
    },
    {
      label: "تظهر عند الدفع",
      value: activeCount,
      hint: "متاحة للعملاء الآن",
      icon: Check,
    },
    {
      label: "مخفية",
      value: hiddenCount,
      hint: "غير معروضة في الدفع",
      icon: EyeOff,
    },
    {
      label: "متوسط الرسوم",
      value: averageFee.toLocaleString("ar-YE"),
      hint: "للمحافظات النشطة (ر.ي)",
      icon: Wallet,
    },
  ];

  const entrance = reduceMotion
    ? { initial: false as const }
    : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className={styles.page}>
      <motion.section className={styles.hero} {...entrance} transition={{ duration: 0.35 }}>
        <div className={styles.aurora} aria-hidden="true">
          <span />
          <span />
        </div>
        <div className={styles.heroBody}>
          <div>
            <span className={styles.eyebrow}>
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              المحافظات والتوصيل
            </span>
            <h2 className={styles.title}>إدارة المحافظات ورسوم التوصيل</h2>
            <p className={styles.subtitle}>
              حدّث الأسعار، تحكّم بالظهور في صفحة الدفع، واحذف بأمان — كل التغييرات
              تصل للمتجر فوراً وبشكل لحظي.
            </p>
          </div>
          <div className={styles.heroActions}>
            {capabilities.isReadOnly && (
              <span className={styles.readOnlyNote}>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                عرض فقط
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void onRefresh()}
              disabled={isLoading}
              className="rounded-full border-[var(--z-border-gold)] bg-[var(--z-surface)] text-[var(--z-text-muted)] hover:text-[var(--z-primary)]"
            >
              <RefreshCw
                className={`ml-2 h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              تحديث
            </Button>
            {capabilities.canCreate && (
              <Button
                type="button"
                size="sm"
                onClick={openAdd}
                className="rounded-full bg-[var(--gold)] text-[#2f2618] hover:bg-[var(--gold-dark)]"
              >
                <Plus className="ml-2 h-4 w-4" aria-hidden="true" />
                محافظة جديدة
              </Button>
            )}
          </div>
        </div>
      </motion.section>

      <section className={styles.statGrid} aria-label="ملخص المحافظات">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.label}
            className={styles.statCard}
            {...entrance}
            transition={{ duration: 0.3, delay: reduceMotion ? 0 : index * 0.05 }}
          >
            <div className={styles.statTop}>
              <span className={styles.statLabel}>{stat.label}</span>
              <span className={styles.statIcon}>
                <stat.icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className={styles.statValue}>{stat.value}</div>
            <div className={styles.statHint}>{stat.hint}</div>
          </motion.div>
        ))}
      </section>

      <section className={styles.panel} aria-label="قائمة المحافظات">
        <div className={styles.toolbar}>
          <div className={styles.panelTitle}>
            <MapPin className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
            قائمة المحافظات
            <span className={styles.panelCount}>{filtered.length}</span>
          </div>
          <div className={styles.toolbarRight}>
            <div className={styles.searchWrap}>
              <Search className={styles.searchIcon} aria-hidden="true" width={14} height={14} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالعربية أو الإنجليزية…"
                aria-label="البحث في المحافظات"
                className={styles.searchInput}
              />
            </div>
            <div className={styles.filters} role="group" aria-label="تصفية المحافظات">
              {(
                [
                  { value: "all", label: "الكل" },
                  { value: "active", label: "نشطة" },
                  { value: "hidden", label: "مخفية" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFilter(option.value)}
                  aria-pressed={filter === option.value}
                  className={`${styles.filterButton} ${filter === option.value ? styles.filterButtonActive : ""}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <MapPin className="h-7 w-7" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-[var(--z-primary)]">
              {governorates.length === 0
                ? "لا توجد محافظات بعد"
                : "لا توجد نتائج مطابقة"}
            </p>
            <p className="mt-1 text-xs text-[var(--z-text-muted)]">
              {governorates.length === 0
                ? "أضف أول محافظة لتبدأ في تحديد رسوم التوصيل."
                : "جرّب كلمة بحث أخرى أو غيّر التصفية."}
            </p>
          </div>
        ) : (
          <>
            <div className={styles.tableShell}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">المحافظة</th>
                    <th scope="col">رسوم التوصيل</th>
                    <th scope="col">الحالة</th>
                    <th scope="col">الطلبات</th>
                    <th scope="col" className="text-left">الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((gov) => (
                    <tr key={gov.id}>
                      <td>
                        <div className={styles.govCell}>
                          <span className={styles.govAvatar} aria-hidden="true">
                            {gov.nameAr.trim().charAt(0)}
                          </span>
                          <div>
                            <div className={styles.govName}>{gov.nameAr}</div>
                            <div className={styles.govLatin}>{gov.name}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`${styles.fee} ${gov.deliveryFee === 0 ? styles.feeFree : ""}`}
                        >
                          {formatFee(gov.deliveryFee)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`${styles.statusBadge} ${gov.isActive ? styles.statusActive : styles.statusHidden}`}
                        >
                          {gov.isActive ? (
                            <Eye className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          )}
                          {gov.isActive ? "تظهر في الدفع" : "مخفية"}
                        </span>
                      </td>
                      <td>
                        <span className={styles.count}>
                          {(gov._count?.orders ?? 0).toLocaleString("ar-YE")}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actions}>
                          {capabilities.canUpdate && (
                            <>
                              <button
                                type="button"
                                className={styles.iconButton}
                                onClick={() => handleToggle(gov)}
                                disabled={busyId === gov.id}
                                aria-label={
                                  gov.isActive
                                    ? `إخفاء ${gov.nameAr} من الدفع`
                                    : `إظهار ${gov.nameAr} في الدفع`
                                }
                                title={gov.isActive ? "إخفاء من الدفع" : "إظهار في الدفع"}
                              >
                                {busyId === gov.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                ) : gov.isActive ? (
                                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                                ) : (
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                )}
                              </button>
                              <button
                                type="button"
                                className={styles.iconButton}
                                onClick={() => openEdit(gov)}
                                aria-label={`تعديل ${gov.nameAr}`}
                                title="تعديل"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          {capabilities.canDelete && (
                            <button
                              type="button"
                              className={`${styles.iconButton} ${styles.iconButtonDanger}`}
                              onClick={() => void handleDelete(gov)}
                              disabled={busyId === gov.id}
                              aria-label={`حذف ${gov.nameAr}`}
                              title="حذف"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          {capabilities.isReadOnly && (
                            <Lock className="h-3.5 w-3.5 text-[var(--z-text-subtle)]" aria-label="عرض فقط" />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.mobileList}>
              {filtered.map((gov) => (
                <article key={gov.id} className={styles.mobileCard}>
                  <div className={styles.mobileTop}>
                    <div className={styles.govCell}>
                      <span className={styles.govAvatar} aria-hidden="true">
                        {gov.nameAr.trim().charAt(0)}
                      </span>
                      <div>
                        <div className={styles.govName}>{gov.nameAr}</div>
                        <div className={styles.govLatin}>{gov.name}</div>
                      </div>
                    </div>
                    <span
                      className={`${styles.statusBadge} ${gov.isActive ? styles.statusActive : styles.statusHidden}`}
                    >
                      {gov.isActive ? "نشطة" : "مخفية"}
                    </span>
                  </div>
                  <div className={styles.mobileFee}>
                    <span className={styles.mobileFeeLabel}>رسوم التوصيل</span>
                    <span className={styles.fee}>{formatFee(gov.deliveryFee)}</span>
                  </div>
                  <div className={styles.mobileActions}>
                    {capabilities.canUpdate && (
                      <button
                        type="button"
                        className={styles.mobileAction}
                        onClick={() => void handleToggle(gov)}
                        disabled={busyId === gov.id}
                      >
                        {gov.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {gov.isActive ? "إخفاء" : "إظهار"}
                      </button>
                    )}
                    {capabilities.canUpdate && (
                      <button
                        type="button"
                        className={styles.mobileAction}
                        onClick={() => openEdit(gov)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        تعديل
                      </button>
                    )}
                    {capabilities.canDelete && (
                      <button
                        type="button"
                        className={styles.mobileAction}
                        onClick={() => void handleDelete(gov)}
                        disabled={busyId === gov.id}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        حذف
                      </button>
                    )}
                    {capabilities.isReadOnly && (
                      <span className={styles.mobileAction}>
                        <Lock className="h-3.5 w-3.5" />
                        عرض فقط
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && !saving) closeDialog();
        }}
      >
        <DialogContent className={styles.dialogContent}>
          <DialogHeader>
            <DialogTitle className={styles.dialogTitle}>
              {editing ? `تعديل «${editing.nameAr}»` : "إضافة محافظة جديدة"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gov-name-ar" className={styles.fieldLabel}>
                الاسم بالعربية *
              </Label>
              <Input
                id="gov-name-ar"
                value={form.nameAr}
                onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
                placeholder="مثال: صنعاء"
                className={styles.fieldInput}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gov-name" className={styles.fieldLabel}>
                الاسم بالإنجليزية *
              </Label>
              <Input
                id="gov-name"
                dir="ltr"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. Sana'a"
                className={`${styles.fieldInput} text-left`}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gov-fee" className={styles.fieldLabel}>
                رسوم التوصيل (ر.ي) *
              </Label>
              <Input
                id="gov-fee"
                type="number"
                min={0}
                max={1000000}
                value={form.deliveryFee}
                onChange={(event) => setForm({ ...form, deliveryFee: event.target.value })}
                placeholder="0 للتوصيل المجاني"
                className={styles.fieldInput}
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={saving}
                className="rounded-full"
              >
                إلغاء
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[var(--gold)] text-[#2f2618] hover:bg-[var(--gold-dark)]"
              >
                {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                {editing ? "حفظ التعديلات" : "إضافة المحافظة"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
