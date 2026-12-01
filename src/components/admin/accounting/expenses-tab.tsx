"use client";

import { useEffect, useState } from "react";
import {
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm, useStepUp } from "@/components/shared/confirm-dialog";
import { fetchWithAuth } from "@/lib/api-client";
import styles from "./expenses-tab.module.css";

interface Expense {
  id: string;
  title: string;
  amount: number;
  category: string;
  note: string | null;
  spentAt: string;
  createdAt: string;
}

const CATEGORIES = [
  { value: "SHIPPING", label: "شحن وتوصيل" },
  { value: "MARKETING", label: "تسويق وإعلان" },
  { value: "RENT", label: "إيجار" },
  { value: "SUPPLIES", label: "مستلزمات" },
  { value: "MAINTENANCE", label: "صيانة وتشغيل" },
  { value: "SALARY", label: "رواتب" },
  { value: "OTHER", label: "أخرى" },
];

const EMPTY_FORM = {
  title: "",
  amount: "",
  category: "OTHER",
  note: "",
  spentAt: new Date().toISOString().slice(0, 10),
};

function labelFor(category: string): string {
  return CATEGORIES.find((item) => item.value === category)?.label || category;
}

export function ExpensesTab() {
  const confirm = useConfirm();
  const stepUp = useStepUp();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ q: "", category: "", from: "", to: "" });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.category) params.set("category", filters.category);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);

    let active = true;
    fetchWithAuth(`/api/admin/expenses?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) throw new Error("load failed");
        const data = await response.json().catch(() => ({}));
        setExpenses(Array.isArray(data.expenses) ? data.expenses : []);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر تحميل المصروفات. أعد المحاولة.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters.q, filters.category, filters.from, filters.to]);

  /** إعادة المحاولة بعد إعادة التحقق إذا طلب الخادم ذلك. */
  const sensitive = async (url: string, options: RequestInit = {}) => {
    const send = () =>
      fetchWithAuth(url, {
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      });

    let response = await send();
    let data = await response.json().catch(() => ({}));
    if (!response.ok && data?.error === "STEP_UP_REQUIRED") {
      const password = await stepUp(
        data?.message || "أدخل كلمة المرور لتأكيد هذه العملية الحساسة:",
      );
      if (!password) return null;
      const verified = await fetchWithAuth("/api/auth/step-up", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      if (!verified.ok) {
        toast.error("تعذّر التحقق", "كلمة المرور غير صحيحة");
        return null;
      }
      response = await send();
      data = await response.json().catch(() => ({}));
    }
    return { response, data };
  };

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (expense: Expense) => {
    setEditing(expense);
    setForm({
      title: expense.title,
      amount: String(expense.amount),
      category: expense.category,
      note: expense.note || "",
      spentAt: expense.spentAt.slice(0, 10),
    });
    setDialogOpen(true);
  };

  const save = async () => {
    const amount = Number(form.amount);
    if (form.title.trim().length < 2 || !Number.isFinite(amount) || amount <= 0) {
      toast.error("بيانات ناقصة", "أدخل العنوان ومبلغاً صحيحاً");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        amount,
        category: form.category,
        note: form.note.trim(),
        spentAt: form.spentAt ? new Date(`${form.spentAt}T00:00:00.000Z`).toISOString() : undefined,
      };
      const result = await sensitive(
        editing ? `/api/admin/expenses/${editing.id}` : "/api/admin/expenses",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر الحفظ", result.data?.error || "تحقق من البيانات");
        return;
      }
      setDialogOpen(false);
      toast.success(editing ? "تم تعديل المصروف" : "تم إضافة المصروف");
      setLoading(true);
      const refresh = await fetchWithAuth("/api/admin/expenses", { cache: "no-store" });
      const data = await refresh.json().catch(() => ({}));
      setExpenses(Array.isArray(data.expenses) ? data.expenses : []);
      setLoading(false);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (expense: Expense) => {
    const ok = await confirm({
      title: `حذف مصروف «${expense.title}»؟`,
      description: "سيُزال من قائمة المصروفات ومن حساب صافي الربح.",
      confirmText: "حذف نهائي",
      variant: "danger",
    });
    if (!ok) return;
    setBusyId(expense.id);
    try {
      const result = await sensitive(`/api/admin/expenses/${expense.id}`, {
        method: "DELETE",
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر الحذف", result.data?.error || "حاول مرة أخرى");
        return;
      }
      toast.success("تم حذف المصروف");
      setExpenses((prev) => prev.filter((item) => item.id !== expense.id));
    } finally {
      setBusyId("");
    }
  };

  const total = expenses.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className={styles.panel} dir="rtl">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>المصروفات</h2>
          <p className={styles.hint}>
            كل مصروف يُخصم من صافي الربح. التعديل يتطلب إعادة التحقق بكلمة المرور.
          </p>
        </div>
        <Button type="button" className={styles.primaryBtn} onClick={openNew}>
          <Plus className="ml-1 h-4 w-4" aria-hidden="true" />
          مصروف جديد
        </Button>
      </header>

      <div className={styles.summary}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>عدد المصروفات</span>
          <strong className={styles.summaryValue}>{expenses.length}</strong>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>إجمالي المعروض</span>
          <strong className={`${styles.summaryValue} ${styles.mono}`}>
            {total.toLocaleString("ar-YE")} ر.ي
          </strong>
        </div>
      </div>

      <div className={styles.filters}>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="expense-search">بحث</Label>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} aria-hidden="true" />
            <Input
              id="expense-search"
              className={styles.input}
              value={filters.q}
              onChange={(event) => setFilters((prev) => ({ ...prev, q: event.target.value }))}
              placeholder="العنوان أو الملاحظة"
            />
          </div>
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="expense-category">التصنيف</Label>
          <select
            id="expense-category"
            className={styles.input}
            value={filters.category}
            onChange={(event) => setFilters((prev) => ({ ...prev, category: event.target.value }))}
          >
            <option value="">كل التصنيفات</option>
            {CATEGORIES.map((category) => (
              <option key={category.value} value={category.value}>{category.label}</option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="expense-from">من تاريخ</Label>
          <Input
            id="expense-from"
            type="date"
            className={styles.input}
            value={filters.from}
            onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))}
          />
        </div>
        <div className={styles.field}>
          <Label className={styles.label} htmlFor="expense-to">إلى تاريخ</Label>
          <Input
            id="expense-to"
            type="date"
            className={styles.input}
            value={filters.to}
            onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))}
          />
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">{error}</p>
      ) : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          جارٍ تحميل المصروفات…
        </div>
      ) : expenses.length === 0 ? (
        <div className={styles.empty} role="status">
          <Wallet aria-hidden="true" />
          لا توجد مصروفات مطابقة. أضف أول مصروف أو غيّر الفلاتر.
        </div>
      ) : (
        <div className={styles.list}>
          {expenses.map((expense) => (
            <div key={expense.id} className={styles.row}>
              <span className={styles.iconWrap}><Wallet aria-hidden="true" /></span>
              <div className={styles.rowBody}>
                <div className={styles.rowTop}>
                  <h3 className={styles.rowTitle}>{expense.title}</h3>
                  <span className={styles.badge}>{labelFor(expense.category)}</span>
                </div>
                <p className={styles.rowMeta}>
                  {new Date(expense.spentAt).toLocaleDateString("ar-YE")}
                  {expense.note ? ` · ${expense.note}` : ""}
                </p>
              </div>
              <strong className={`${styles.amount} ${styles.mono}`}>
                {expense.amount.toLocaleString("ar-YE")} ر.ي
              </strong>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => openEdit(expense)}
                  aria-label={`تعديل ${expense.title}`}
                  title="تعديل"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                  onClick={() => void remove(expense)}
                  disabled={busyId === expense.id}
                  aria-label={`حذف ${expense.title}`}
                  title="حذف"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className={styles.notice}>
        <ShieldCheck aria-hidden="true" />
        <span>المحاسبة للإدارة فقط؛ لا توجد واجهة أو تقارير محاسبية للتاجر.</span>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.title}>
              {editing ? "تعديل المصروف" : "إضافة مصروف"}
            </DialogTitle>
            <DialogDescription className={styles.hint}>
              يُضاف المبلغ مباشرة إلى قائمة المصروفات ويُخصم من صافي الربح.
            </DialogDescription>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <Label className={styles.label} htmlFor="expense-title">العنوان</Label>
              <Input
                id="expense-title"
                className={styles.input}
                value={form.title}
                maxLength={120}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="مثال: شحن طلبات"
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label} htmlFor="expense-amount">المبلغ (ر.ي)</Label>
              <Input
                id="expense-amount"
                className={styles.input}
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label} htmlFor="expense-form-category">التصنيف</Label>
              <select
                id="expense-form-category"
                className={styles.input}
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
              >
                {CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>{category.label}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <Label className={styles.label} htmlFor="expense-date">التاريخ</Label>
              <Input
                id="expense-date"
                type="date"
                className={styles.input}
                value={form.spentAt}
                onChange={(event) => setForm((prev) => ({ ...prev, spentAt: event.target.value }))}
              />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label} htmlFor="expense-note">ملاحظة (اختياري)</Label>
              <Input
                id="expense-note"
                className={styles.input}
                value={form.note}
                maxLength={300}
                onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
                placeholder="تفاصيل إضافية"
              />
            </div>
          </div>
          <div className={styles.actions}>
            <Button
              type="button"
              className={styles.primaryBtn}
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? "جارٍ الحفظ…" : "حفظ"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className={styles.ghostBtn}
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              إلغاء
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
