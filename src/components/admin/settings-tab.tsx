"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Clock3,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Loader2,
  Mail,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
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
import {
  fetchDeviceSessions,
  renameDeviceSession,
  revokeDeviceSession,
  type DeviceSession,
} from "@/lib/client-session";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm, useStepUp } from "@/components/shared/confirm-dialog";
import { OptimizedImage } from "@/components/ui/optimized-image";
import type { PublicPaymentAccount } from "@/lib/payment-accounts";
import {
  PaymentAccountDialog,
  type PaymentAccountFormValue,
  type PaymentAccountTypeValue,
} from "./payment-account-dialog";
import styles from "./settings-tab.module.css";

interface TransferInfo {
  name: string;
  phone: string;
}

const TYPE_LABEL: Record<PaymentAccountTypeValue, string> = {
  WALLET: "محفظة",
  BANK: "بنك",
  TRANSFER: "حوالة",
};

function typeIcon(type: PaymentAccountTypeValue) {
  if (type === "BANK") return <Building2 className="h-5 w-5" aria-hidden="true" />;
  if (type === "TRANSFER") return <Send className="h-5 w-5" aria-hidden="true" />;
  return <Wallet className="h-5 w-5" aria-hidden="true" />;
}

export function SettingsTab({ email }: { email: string }) {
  const confirm = useConfirm();
  const stepUp = useStepUp();

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<PublicPaymentAccount[]>([]);
  const [transfer, setTransfer] = useState<TransferInfo>({ name: "", phone: "" });
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [devicesVisible, setDevicesVisible] = useState(true);
  const [stepUpUntil, setStepUpUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [currentEmail, setCurrentEmail] = useState(email);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [emailForm, setEmailForm] = useState({ currentPassword: "", newEmail: "" });
  const [saving, setSaving] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentAccountFormValue | null>(null);
  const [dialogKey, setDialogKey] = useState(0);
  const [renaming, setRenaming] = useState<DeviceSession | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const load = useCallback(async () => {
    try {
      const [accountsRes, transferRes, deviceSessions] = await Promise.all([
        fetch("/api/admin/payment-accounts", { credentials: "include", cache: "no-store" }),
        fetch("/api/admin/payment-transfer-info", { credentials: "include", cache: "no-store" }),
        fetchDeviceSessions(),
      ]);
      setDevices(deviceSessions);
      if (accountsRes.ok) {
        const data = await accountsRes.json().catch(() => ({}));
        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      }
      if (transferRes.ok) {
        const data = await transferRes.json().catch(() => ({}));
        if (data.info) {
          setTransfer({
            name: String(data.info.name || ""),
            phone: String(data.info.phone || ""),
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // تحديث خفيف للعدّاد كل 30 ثانية (لا يؤثر على بقية اللوحة)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  /** طلب حساس: إن طلب الخادم إعادة تحقق نفتح النافذة ثم نعيد الطلب مرة واحدة. */
  const sensitive = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const send = () =>
        fetch(url, {
          ...options,
          credentials: "include",
          headers: { "Content-Type": "application/json", ...(options.headers || {}) },
        });

      let response = await send();
      let data = await response.json().catch(() => ({}));
      if (!response.ok && data?.error === "STEP_UP_REQUIRED") {
        const password = await stepUp(
          data?.message || "أدخل كلمة المرور لتأكيد هذه العملية الحساسة:",
        );
        if (!password) return null;
        const stepUpResponse = await fetch("/api/auth/step-up", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        if (!stepUpResponse.ok) {
          toast.error("تعذّر التحقق", "كلمة المرور غير صحيحة");
          return null;
        }
        response = await send();
        data = await response.json().catch(() => ({}));
      }
      return { response, data };
    },
    [stepUp],
  );

  const saveTransfer = async () => {
    setSaving("transfer");
    try {
      const result = await sensitive("/api/admin/payment-transfer-info", {
        method: "PUT",
        body: JSON.stringify(transfer),
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر الحفظ", result.data?.error || "تحقق من البيانات");
        return;
      }
      toast.success("تم حفظ بيانات الحوالة", "تظهر الآن في نافذة الدفع");
    } finally {
      setSaving(null);
    }
  };

  const savePassword = async () => {
    if (passwordForm.newPassword.length < 12) {
      toast.error("كلمة المرور قصيرة", "استخدم 12 حرفاً على الأقل");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("تأكيد غير مطابق", "أعد إدخال كلمة المرور الجديدة");
      return;
    }
    setSaving("password");
    try {
      const result = await sensitive("/api/admin/reset-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر تغيير كلمة المرور", result.data?.error || "تحقق من البيانات");
        return;
      }
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success("تم تغيير كلمة المرور", "استخدم كلمة المرور الجديدة عند الدخول التالي");
    } finally {
      setSaving(null);
    }
  };

  const saveEmail = async () => {
    setSaving("email");
    try {
      const result = await sensitive("/api/admin/change-email", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: emailForm.currentPassword,
          newEmail: emailForm.newEmail,
        }),
      });
      if (!result) return;
      if (!result.response.ok) {
        toast.error("تعذّر تغيير البريد", result.data?.error || "تحقق من البيانات");
        return;
      }
      setCurrentEmail(String(result.data?.email || emailForm.newEmail));
      setEmailForm({ currentPassword: "", newEmail: "" });
      toast.success("تم تغيير البريد الإلكتروني");
    } finally {
      setSaving(null);
    }
  };

  const openNew = () => {
    setEditing(null);
    setDialogKey((value) => value + 1);
    setDialogOpen(true);
  };

  const openEdit = (account: PublicPaymentAccount) => {
    setEditing({
      id: account.id,
      title: account.title,
      type: account.type,
      recipientName: account.recipientName || "",
      phone: account.phone || "",
      accountNumber: account.accountNumber || "",
      bankName: account.bankName || "",
      instructions: account.instructions || "",
      iconUrl: account.iconUrl || "",
      isActive: true,
      order: account.order,
    });
    setDialogKey((value) => value + 1);
    setDialogOpen(true);
  };

  const saveAccount = async (value: PaymentAccountFormValue) => {
    const isEdit = Boolean(value.id);
    const { id: _id, ...payload } = value;
    const result = await sensitive(
      isEdit ? `/api/admin/payment-accounts/${value.id}` : "/api/admin/payment-accounts",
      {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      },
    );
    if (!result) return;
    if (!result.response.ok) {
      toast.error("تعذّر الحفظ", result.data?.error || "تحقق من البيانات");
      return;
    }
    setDialogOpen(false);
    toast.success(isEdit ? "تم تحديث الحساب" : "تمت إضافة الحساب");
    await load();
  };

  const deleteAccount = async (account: PublicPaymentAccount) => {
    const ok = await confirm({
      title: `حذف ${account.title}؟`,
      description: "لن يظهر هذا الحساب للعملاء بعد الحذف. لا يمكن التراجع.",
      confirmText: "حذف نهائي",
      variant: "danger",
    });
    if (!ok) return;

    const result = await sensitive(`/api/admin/payment-accounts/${account.id}`, {
      method: "DELETE",
    });
    if (!result) return;
    if (!result.response.ok) {
      toast.error("تعذّر الحذف", result.data?.error || "حاول مرة أخرى");
      return;
    }
    toast.success("تم حذف الحساب");
    await load();
  };

  const revokeSession = async (device: DeviceSession) => {
    const ok = await confirm({
      title: "إنهاء هذه الجلسة؟",
      description: "سيُسجَّل خروج هذا الجهاز من حسابك فوراً.",
      confirmText: "إنهاء الجلسة",
      variant: "danger",
    });
    if (!ok) return;
    const revoked = await revokeDeviceSession(device.id);
    if (!revoked) {
      toast.error("تعذّر إنهاء الجلسة", "حاول مرة أخرى");
      return;
    }
    toast.success("تم إنهاء الجلسة");
    await load();
  };

  const openRename = (device: DeviceSession) => {
    setRenaming(device);
    setRenameValue(device.deviceLabel || "");
  };

  const saveRename = async () => {
    if (!renaming || !renameValue.trim()) return;
    setSaving("rename");
    try {
      const ok = await renameDeviceSession(renaming.id, renameValue.trim().slice(0, 80));
      if (!ok) {
        toast.error("تعذّر حفظ الاسم", "حاول مرة أخرى");
        return;
      }
      setRenaming(null);
      toast.success("تم تغيير اسم الجهاز");
      await load();
    } finally {
      setSaving(null);
    }
  };

  const performStepUp = async () => {
    const password = await stepUp("أدخل كلمة المرور لإعادة التحقق من هويتك:");
    if (!password) return;
    setSaving("stepUp");
    try {
      const response = await fetch("/api/auth/step-up", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        toast.error("تعذّر التحقق", "كلمة المرور غير صحيحة");
        return;
      }
      setStepUpUntil(Date.now() + 5 * 60 * 1000);
      toast.success("تم التحقق", "صلاحية العمليات الحساسة مفعّلة لمدة 5 دقائق");
    } finally {
      setSaving(null);
    }
  };

  const remainingMs = Math.max(0, stepUpUntil - now);
  const stepUpActive = remainingMs > 0;

  if (loading) {
    return (
      <div className={styles.loading} role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        جارٍ تحميل الإعدادات…
      </div>
    );
  }

  return (
    <div className={styles.settings} dir="rtl">
      <header className={styles.header}>
        <h2 className={styles.title}>الإعدادات</h2>
        <p className={styles.subtitle}>
          إدارة بيانات حسابك ومعلومات الدفع التي تظهر للعملاء، من مكان واحد.
        </p>
      </header>

      <div className={styles.notice}>
        <ShieldCheck aria-hidden="true" />
        <span>
          أي تعديل على بيانات الدفع يتطلب إعادة التحقق بكلمة المرور. الأرقام
          مشفّرة في قاعدة البيانات ولا تظهر في سجلات الخادم.
        </span>
      </div>

      <section className={styles.section} aria-labelledby="settings-account-title">
        <div className={styles.sectionHead}>
          <span className={styles.sectionIcon}><KeyRound aria-hidden="true" /></span>
          <div>
            <h3 className={styles.sectionTitle} id="settings-account-title">بيانات الحساب</h3>
            <p className={styles.sectionHint}>تغيير كلمة المرور والبريد الإلكتروني.</p>
          </div>
        </div>

        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="settings-current-password">
              كلمة المرور الحالية
            </Label>
            <Input
              id="settings-current-password"
              className={styles.input}
              type="password"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))
              }
            />
            <Label className={styles.label} htmlFor="settings-new-password">
              كلمة المرور الجديدة
            </Label>
            <Input
              id="settings-new-password"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))
              }
            />
            <Label className={styles.label} htmlFor="settings-confirm-password">
              تأكيد كلمة المرور الجديدة
            </Label>
            <Input
              id="settings-confirm-password"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={passwordForm.confirmPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, confirmPassword: event.target.value }))
              }
            />
            <p className={styles.hint}>12 حرفاً على الأقل. لا تُعرض كلمة المرور هنا بعد الحفظ.</p>
            <div className={styles.actions}>
              <Button
                type="button"
                className={styles.primaryBtn}
                onClick={() => void savePassword()}
                disabled={saving === "password"}
              >
                {saving === "password" ? "جارٍ الحفظ…" : "تغيير كلمة المرور"}
              </Button>
            </div>
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="settings-email">
              البريد الإلكتروني الحالي
            </Label>
            <Input id="settings-email" className={styles.input} value={currentEmail} readOnly dir="ltr" />
            <Label className={styles.label} htmlFor="settings-new-email">
              البريد الإلكتروني الجديد
            </Label>
            <Input
              id="settings-new-email"
              className={styles.input}
              type="email"
              dir="ltr"
              autoComplete="email"
              placeholder="name@example.com"
              value={emailForm.newEmail}
              onChange={(event) =>
                setEmailForm((prev) => ({ ...prev, newEmail: event.target.value }))
              }
            />
            <Label className={styles.label} htmlFor="settings-email-password">
              كلمة المرور الحالية للتأكيد
            </Label>
            <Input
              id="settings-email-password"
              className={styles.input}
              type="password"
              autoComplete="current-password"
              value={emailForm.currentPassword}
              onChange={(event) =>
                setEmailForm((prev) => ({ ...prev, currentPassword: event.target.value }))
              }
            />
            <div className={styles.actions}>
              <Button
                type="button"
                className={styles.primaryBtn}
                onClick={() => void saveEmail()}
                disabled={saving === "email"}
              >
                {saving === "email" ? "جارٍ الحفظ…" : "تغيير البريد"}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="settings-financial-title">
        <div className={styles.sectionHead}>
          <span className={styles.sectionIcon}><Landmark aria-hidden="true" /></span>
          <div>
            <h3 className={styles.sectionTitle} id="settings-financial-title">المعلومات المالية</h3>
            <p className={styles.sectionHint}>
              ما تدخله هنا يظهر للعميل داخل نافذة الدفع فوراً.
            </p>
          </div>
        </div>

        <div className={styles.subhead}>
          <h4 className={styles.subtitleSmall}>معلومات الحوالة</h4>
          <Mail className="h-4 w-4 text-[var(--z-text-subtle)]" aria-hidden="true" />
        </div>
        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="settings-transfer-name">
              اسم المستلم
            </Label>
            <Input
              id="settings-transfer-name"
              className={styles.input}
              value={transfer.name}
              maxLength={80}
              placeholder="الاسم الذي يظهر في خيار الحوالة"
              onChange={(event) => setTransfer((prev) => ({ ...prev, name: event.target.value }))}
            />
          </div>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="settings-transfer-phone">
              رقم الجوال / المستلم
            </Label>
            <Input
              id="settings-transfer-phone"
              className={styles.input}
              value={transfer.phone}
              maxLength={40}
              dir="ltr"
              placeholder="+9677..."
              onChange={(event) => setTransfer((prev) => ({ ...prev, phone: event.target.value }))}
            />
          </div>
        </div>
        <div className={styles.actions}>
          <Button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void saveTransfer()}
            disabled={saving === "transfer"}
          >
            {saving === "transfer" ? "جارٍ الحفظ…" : "حفظ معلومات الحوالة"}
          </Button>
        </div>

        <div className={styles.divider} role="presentation" />

        <div className={styles.subhead}>
          <h4 className={styles.subtitleSmall}>المحافظ والبنوك</h4>
          <Button type="button" className={styles.primaryBtn} onClick={openNew}>
            <Plus className="ml-1 h-4 w-4" aria-hidden="true" />
            إضافة حساب
          </Button>
        </div>

        {accounts.length === 0 ? (
          <div className={styles.empty}>
            <Wallet aria-hidden="true" />
            لا توجد محافظ أو بنوك بعد. أضف أول خدمة ليظهر اسمها وأيقونتها في نافذة الدفع.
          </div>
        ) : (
          <div className={styles.accountList}>
            {accounts.map((account) => (
              <div key={account.id} className={styles.accountRow}>
                <span className={styles.iconWrap}>
                  {account.iconUrl ? (
                    <OptimizedImage
                      src={account.iconUrl}
                      alt={`أيقونة ${account.title}`}
                      width={48}
                      height={48}
                      className={styles.iconImage}
                    />
                  ) : (
                    typeIcon(account.type)
                  )}
                </span>
                <div className={styles.accountBody}>
                  <div className={styles.accountTitleRow}>
                    <h5 className={styles.accountTitle}>{account.title}</h5>
                    <span className={styles.badge}>{TYPE_LABEL[account.type]}</span>
                  </div>
                  <div className={styles.details}>
                    {account.recipientName ? (
                      <div className={styles.detail}>
                        <span className={styles.detailLabel}>اسم المستلم</span>
                        <span className={styles.detailValue}>{account.recipientName}</span>
                      </div>
                    ) : null}
                    {account.phone ? (
                      <div className={styles.detail}>
                        <span className={styles.detailLabel}>الهاتف</span>
                        <span className={`${styles.detailValue} ${styles.ltr}`}>{account.phone}</span>
                      </div>
                    ) : null}
                    {account.accountNumber ? (
                      <div className={styles.detail}>
                        <span className={styles.detailLabel}>رقم الحساب / المحفظة</span>
                        <span className={`${styles.detailValue} ${styles.ltr}`}>{account.accountNumber}</span>
                      </div>
                    ) : null}
                    {account.bankName ? (
                      <div className={styles.detail}>
                        <span className={styles.detailLabel}>البنك</span>
                        <span className={styles.detailValue}>{account.bankName}</span>
                      </div>
                    ) : null}
                  </div>
                  {account.instructions ? (
                    <p className={styles.instructions}>{account.instructions}</p>
                  ) : null}
                </div>
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => openEdit(account)}
                    aria-label={`تعديل ${account.title}`}
                    title="تعديل"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconButton} ${styles.iconButtonDanger}`}
                    onClick={() => void deleteAccount(account)}
                    aria-label={`حذف ${account.title}`}
                    title="حذف"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {devicesVisible ? (
        <section
          id="settings-devices-content"
          className={styles.section}
          aria-labelledby="settings-devices-title"
        >
        <div className={styles.sectionHead}>
          <span className={styles.sectionIcon}><Monitor aria-hidden="true" /></span>
          <div style={{ flex: 1 }}>
            <h3 className={styles.sectionTitle} id="settings-devices-title">أجهزتي والجلسات</h3>
            <p className={styles.sectionHint}>
              راجع الأجهزة المسجّلة الدخول إلى حسابك، وأنهِ أي جلسة غير مألوفة.
            </p>
          </div>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => setDevicesVisible((value) => !value)}
            aria-expanded={devicesVisible}
            aria-controls="settings-devices-content"
          >
            <EyeOff className="ml-1 h-4 w-4" aria-hidden="true" />
            إخفاء القسم
          </button>
        </div>

        {devices.length === 0 ? (
          <div className={styles.empty} role="status">
            <Smartphone aria-hidden="true" />
            لا توجد جلسات نشطة حالياً.
          </div>
        ) : (
          <div className={styles.deviceList} id="settings-devices-list">
            {devices.map((device) => (
              <div key={device.id} className={styles.deviceRow}>
                <span className={styles.deviceIcon}>
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className={styles.deviceBody}>
                  <h4 className={styles.deviceTitle}>
                    {device.deviceLabel || "جهاز بلا اسم"}
                    <span
                      className={`${styles.statusChip} ${device.active ? "" : styles.statusChipIdle}`}
                    >
                      {device.active ? "نشطة" : "منتهية"}
                    </span>
                  </h4>
                  <p className={styles.deviceMeta}>
                    <span dir="ltr">{device.ipAddress || "—"}</span>
                    {" · "}
                    آخر نشاط: {new Date(device.lastUsedAt).toLocaleString("ar")}
                    {" · "}
                    تنتهي: {new Date(device.expiresAt).toLocaleDateString("ar")}
                  </p>
                </div>
                <div className={styles.deviceActions}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => openRename(device)}
                    aria-label={`تعديل اسم جهاز ${device.deviceLabel || "بلا اسم"}`}
                    title="تعديل الاسم"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {device.active ? (
                    <button
                      type="button"
                      className={`${styles.iconButton} ${styles.iconButtonDanger}`}
                      onClick={() => void revokeSession(device)}
                      aria-label={`إنهاء جلسة ${device.deviceLabel || "بلا اسم"}`}
                      title="إنهاء الجلسة"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        </section>
      ) : (
        <section
          className={`${styles.section} ${styles.sectionCollapsed}`}
          aria-labelledby="settings-devices-title"
        >
          <div className={styles.collapsedRow}>
            <span className={styles.sectionIcon}><Monitor aria-hidden="true" /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 className={styles.sectionTitle} id="settings-devices-title">أجهزتي والجلسات</h3>
              <p className={styles.sectionHint}>القسم مخفي — لا تظهر الجلسات في هذه اللوحة.</p>
            </div>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => setDevicesVisible(true)}
              aria-expanded={false}
              aria-controls="settings-devices-content"
            >
              <Eye className="ml-1 h-4 w-4" aria-hidden="true" />
              إظهار القسم
            </button>
          </div>
        </section>
      )}

      <section className={styles.section} aria-labelledby="settings-stepup-title">
        <div className={styles.sectionHead}>
          <span className={styles.sectionIcon}><ShieldCheck aria-hidden="true" /></span>
          <div>
            <h3 className={styles.sectionTitle} id="settings-stepup-title">إعادة التحقق</h3>
            <p className={styles.sectionHint}>
              تفعيل صلاحية العمليات الحساسة لمدة 5 دقائق بتأكيد كلمة المرور.
            </p>
          </div>
        </div>

        <div className={styles.stepUpBox}>
          <div className={styles.stepUpText}>
            {stepUpActive ? (
              <Clock3 aria-hidden="true" />
            ) : (
              <ShieldCheck aria-hidden="true" />
            )}
            <div>
              <p className={styles.stepUpTitle}>
                {stepUpActive ? "الجلسة موثّقة حالياً" : "لا يوجد تحقق حديث"}
              </p>
              <p className={`${styles.hint} ${styles.countdown}`}>
                {stepUpActive
                  ? `باقي ${Math.ceil(remainingMs / 60_000)} دقيقة على صلاحية العمليات الحساسة`
                  : "أعد التحقق قبل تعديل البيانات المالية أو تغيير البريد."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void performStepUp()}
            disabled={saving === "stepUp"}
          >
            <RefreshCw className="ml-1 h-4 w-4" aria-hidden="true" />
            {saving === "stepUp" ? "جارٍ التحقق…" : "إعادة التحقق"}
          </Button>
        </div>
      </section>

      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.sectionTitle}>تعديل اسم الجهاز</DialogTitle>
            <DialogDescription className={styles.sectionHint}>
              اسم سهل التذكر يميّز هذا الجهاز بين جلساتك.
            </DialogDescription>
          </DialogHeader>
          <div className={styles.renameRow}>
            <Label className={styles.label} htmlFor="device-rename-input">اسم الجهاز</Label>
            <Input
              id="device-rename-input"
              className={styles.input}
              value={renameValue}
              maxLength={80}
              onChange={(event) => setRenameValue(event.target.value)}
              placeholder="مثال: جوال زينة"
            />
            <div className={styles.actions}>
              <Button
                type="button"
                className={styles.primaryBtn}
                onClick={() => void saveRename()}
                disabled={saving === "rename" || !renameValue.trim()}
              >
                {saving === "rename" ? "جارٍ الحفظ…" : "حفظ"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className={styles.ghostBtn}
                onClick={() => setRenaming(null)}
              >
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PaymentAccountDialog
        key={dialogKey}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        onSave={saveAccount}
      />
    </div>
  );
}
