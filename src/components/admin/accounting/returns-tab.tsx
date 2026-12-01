"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Undo2, Wallet } from "lucide-react";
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

interface ReturnRow {
  id: string;
  amount: number;
  reason: string;
  status: string;
  createdAt: string;
  order: {
    id: string;
    status: string;
    totalAmount: number;
    customer: { name: string };
  };
  createdBy: { name: string } | null;
}

interface DeliveredOption {
  id: string;
  totalAmount: number;
  customer: { name: string };
}

export function ReturnsTab() {
  const confirm = useConfirm();
  const stepUp = useStepUp();

  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [orders, setOrders] = useState<DeliveredOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchWithAuth("/api/admin/accounting/returns", { cache: "no-store" }),
      fetchWithAuth("/api/admin/accounting/delivered-orders?take=200", { cache: "no-store" }),
    ])
      .then(async ([returnsRes, ordersRes]) => {
        if (!active) return;
        if (!returnsRes.ok || !ordersRes.ok) throw new Error("load failed");
        const returnsData = await returnsRes.json().catch(() => ({}));
        const ordersData = await ordersRes.json().catch(() => ({}));
        setReturns(Array.isArray(returnsData.returns) ? returnsData.returns : []);
        setOrders(Array.isArray(ordersData.orders) ? ordersData.orders : []);
        setError("");
      })
      .catch(() => {
        if (active) setError("تعذّر تحميل المرتجعات. أعد المحاولة.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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

  const save = async () => {
    if (!orderId || reason.trim().length < 2) {
      toast.error("بيانات ناقصة", "اختر الطلب واكتب سبب المرتجع");
      return;
    }
    setSaving(true);
    try {
      const result = await sensitive("/api/admin/accounting/returns", {
        method: "POST",
        body: JSON.stringify({ orderId, reason: reason.trim() }),
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر التسجيل", result.data?.error || "تحقق من البيانات");
        return;
      }
      setDialogOpen(false);
      setOrderId("");
      setReason("");
      toast.success("تم تسجيل المرتجع", "سيُعاد المخزون عند تأكيد الاسترداد");
      const refresh = await fetchWithAuth("/api/admin/accounting/returns", { cache: "no-store" });
      const data = await refresh.json().catch(() => ({}));
      setReturns(Array.isArray(data.returns) ? data.returns : []);
    } finally {
      setSaving(false);
    }
  };

  const refund = async (row: ReturnRow) => {
    const ok = await confirm({
      title: "تأكيد استرداد المرتجع؟",
      description: "سيُخصم المبلغ من الإحصاءات ويُعاد المخزون للمنتجات مرة واحدة.",
      confirmText: "تأكيد الاسترداد",
      variant: "danger",
    });
    if (!ok) return;
    setBusyId(row.id);
    try {
      const result = await sensitive(`/api/admin/accounting/returns/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "REFUNDED" }),
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر الاسترداد", result.data?.error || "حاول مرة أخرى");
        return;
      }
      setReturns((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: "REFUNDED" } : item)),
      );
      toast.success("تم الاسترداد", "أُعيدت الكميات إلى المخزون");
    } finally {
      setBusyId("");
    }
  };

  const selected = orders.find((order) => order.id === orderId);
  const refundedTotal = returns
    .filter((row) => row.status === "REFUNDED")
    .reduce((sum, row) => sum + row.amount, 0);

  return (
    <section className={styles.panel} dir="rtl" aria-labelledby="returns-title">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title} id="returns-title">المرتجعات</h2>
          <p className={styles.hint}>
            تُسجَّل على طلب مسلَّم، ولا تُخصم من صافي الربح إلا بعد تأكيد الاسترداد.
          </p>
        </div>
        <Button type="button" className={styles.primaryBtn} onClick={() => setDialogOpen(true)}>
          <Plus className="ml-1 h-4 w-4" aria-hidden="true" />
          مرتجع جديد
        </Button>
      </header>

      <div className={styles.summary}>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>عدد المرتجعات</span>
          <strong className={styles.summaryValue}>{returns.length}</strong>
        </div>
        <div className={styles.summaryCard}>
          <span className={styles.summaryLabel}>المسترد فعلياً</span>
          <strong className={`${styles.summaryValue} ${styles.mono}`}>
            {refundedTotal.toLocaleString("ar-YE")} ر.ي
          </strong>
        </div>
      </div>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      {loading ? (
        <div className={styles.loading} role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          جارٍ تحميل المرتجعات…
        </div>
      ) : returns.length === 0 ? (
        <div className={styles.empty} role="status">
          <Undo2 aria-hidden="true" />
          لا توجد مرتجعات مسجّلة بعد.
        </div>
      ) : (
        <div className={styles.list}>
          {returns.map((row) => (
            <div key={row.id} className={styles.row}>
              <span className={styles.iconWrap}><RotateCcw aria-hidden="true" /></span>
              <div className={styles.rowBody}>
                <div className={styles.rowTop}>
                  <h3 className={styles.rowTitle}>
                    #{row.order.id.slice(-8)} · {row.order.customer.name}
                  </h3>
                  <span
                    className={`${styles.badge} ${row.status === "REFUNDED" ? styles.badgeSuccess : ""}`}
                  >
                    {row.status === "REFUNDED" ? "مُسترد" : "مسجّل"}
                  </span>
                </div>
                <p className={styles.rowMeta}>
                  {row.reason} · {new Date(row.createdAt).toLocaleDateString("ar-YE")}
                  {row.createdBy ? ` · ${row.createdBy.name}` : ""}
                </p>
              </div>
              <strong className={`${styles.amount} ${styles.mono}`}>
                {row.amount.toLocaleString("ar-YE")} ر.ي
              </strong>
              {row.status !== "REFUNDED" ? (
                <div className={styles.actions}>
                  <Button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => void refund(row)}
                    disabled={busyId === row.id}
                  >
                    <Wallet className="ml-1 h-4 w-4" aria-hidden="true" />
                    استرداد
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.title}>تسجيل مرتجع جديد</DialogTitle>
            <DialogDescription className={styles.hint}>
              يُسجَّل المبلغ كامل الطلب، ويُعاد المخزون عند تأكيد الاسترداد.
            </DialogDescription>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label} htmlFor="return-order">الطلب المسلَّم</Label>
              <select
                id="return-order"
                className={styles.input}
                value={orderId}
                onChange={(event) => setOrderId(event.target.value)}
              >
                <option value="">اختر طلباً</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    #{order.id.slice(-8)} · {order.customer.name} · {order.totalAmount.toLocaleString("ar-YE")} ر.ي
                  </option>
                ))}
              </select>
            </div>
            {selected ? (
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <span className={styles.summaryLabel}>مبلغ المرتجع</span>
                <strong className={`${styles.summaryValue} ${styles.mono}`}>
                  {selected.totalAmount.toLocaleString("ar-YE")} ر.ي
                </strong>
              </div>
            ) : null}
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label} htmlFor="return-reason">السبب</Label>
              <Input
                id="return-reason"
                className={styles.input}
                value={reason}
                maxLength={300}
                onChange={(event) => setReason(event.target.value)}
                placeholder="مثال: رفض العميل للمنتج"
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
              {saving ? "جارٍ الحفظ…" : "حفظ المرتجع"}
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
    </section>
  );
}
