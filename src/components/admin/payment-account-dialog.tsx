"use client";

import { useState } from "react";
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
import { OptimizedImage } from "@/components/ui/optimized-image";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import styles from "./settings-tab.module.css";

export type PaymentAccountTypeValue = "WALLET" | "BANK" | "TRANSFER";

export interface PaymentAccountFormValue {
  id?: string;
  title: string;
  type: PaymentAccountTypeValue;
  recipientName: string;
  phone: string;
  accountNumber: string;
  bankName: string;
  instructions: string;
  iconUrl: string;
  isActive: boolean;
  order: number;
}

const EMPTY: PaymentAccountFormValue = {
  title: "",
  type: "WALLET",
  recipientName: "",
  phone: "",
  accountNumber: "",
  bankName: "",
  instructions: "",
  iconUrl: "",
  isActive: true,
  order: 0,
};

async function uploadIcon(file: File): Promise<string | null> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folderPath", "/Store_UI/payment-accounts");

  const response = await fetch("/api/upload/upload", {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  return typeof data?.url === "string" ? data.url : null;
}

export function PaymentAccountDialog({
  open,
  onOpenChange,
  initial,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: PaymentAccountFormValue | null;
  onSave: (value: PaymentAccountFormValue) => Promise<void> | void;
}) {
  const [form, setForm] = useState<PaymentAccountFormValue>(initial ?? EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>(initial?.iconUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isBank = form.type === "BANK";
  const isTransfer = form.type === "TRANSFER";

  const set = <K extends keyof PaymentAccountFormValue>(
    key: K,
    value: PaymentAccountFormValue[K],
  ) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleFile = (next: File | null) => {
    if (!next) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
      toast.error("صيغة غير مدعومة", "استخدم صورة JPG أو PNG أو WEBP");
      return;
    }
    if (next.size > 5 * 1024 * 1024) {
      toast.error("الصورة كبيرة جداً", "الحد الأقصى 5 ميجابايت");
      return;
    }
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  };

  const save = async () => {
    if (form.title.trim().length < 2 || form.accountNumber.trim().length < 1) {
      setError("أدخل اسم الخدمة ورقم الحساب/المحفظة");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const iconUrl = file ? await uploadIcon(file) : form.iconUrl;
      if (file && !iconUrl) {
        toast.error("تعذّر رفع الأيقونة", "حاول مرة أخرى أو احفظ بدونها");
        return;
      }
      await onSave({
        ...form,
        iconUrl: iconUrl ?? "",
        recipientName: form.recipientName.trim(),
        phone: form.phone.trim(),
        accountNumber: form.accountNumber.trim(),
        bankName: isBank ? form.bankName.trim() : "",
        instructions: isTransfer ? form.instructions.trim() : "",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={styles.section}>
        <DialogHeader>
          <DialogTitle className={styles.sectionTitle}>
            {initial?.id ? "تعديل حساب الدفع" : "إضافة حساب دفع"}
          </DialogTitle>
          <DialogDescription className={styles.sectionHint}>
            تظهر هذه البيانات للعميل داخل نافذة الدفع بعد الحفظ.
          </DialogDescription>
        </DialogHeader>

        <div className={styles.gridTwo}>
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-type">
              نوع الحساب
            </Label>
            <select
              id="payment-account-type"
              className={styles.input}
              value={form.type}
              onChange={(event) => set("type", event.target.value as PaymentAccountTypeValue)}
            >
              <option value="WALLET">محفظة إلكترونية</option>
              <option value="BANK">حساب بنكي</option>
              <option value="TRANSFER">حوالة مالية</option>
            </select>
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-title">
              اسم الخدمة
            </Label>
            <Input
              id="payment-account-title"
              className={styles.input}
              value={form.title}
              maxLength={80}
              placeholder="مثال: محفظة جيب"
              onChange={(event) => set("title", event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-recipient">
              اسم المستلم
            </Label>
            <Input
              id="payment-account-recipient"
              className={styles.input}
              value={form.recipientName}
              maxLength={80}
              placeholder="الاسم الذي يظهر للعميل"
              onChange={(event) => set("recipientName", event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-phone">
              رقم الهاتف / الجوال
            </Label>
            <Input
              id="payment-account-phone"
              className={styles.input}
              value={form.phone}
              maxLength={40}
              dir="ltr"
              inputMode="tel"
              placeholder="+9677..."
              onChange={(event) => set("phone", event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-number">
              {isBank ? "رقم الحساب البنكي" : "رقم المحفظة / النقطة"}
            </Label>
            <Input
              id="payment-account-number"
              className={styles.input}
              value={form.accountNumber}
              maxLength={120}
              dir="ltr"
              placeholder="رقم الحساب أو المحفظة"
              onChange={(event) => set("accountNumber", event.target.value)}
            />
          </div>

          {isBank ? (
            <div className={styles.field}>
              <Label className={styles.label} htmlFor="payment-account-bank">
                اسم البنك
              </Label>
              <Input
                id="payment-account-bank"
                className={styles.input}
                value={form.bankName}
                maxLength={80}
                placeholder="اسم البنك"
                onChange={(event) => set("bankName", event.target.value)}
              />
            </div>
          ) : null}

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-order">
              ترتيب العرض
            </Label>
            <Input
              id="payment-account-order"
              className={styles.input}
              type="number"
              min={0}
              max={1000}
              value={form.order}
              onChange={(event) => set("order", Number(event.target.value) || 0)}
            />
          </div>

          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-active">
              الحالة
            </Label>
            <select
              id="payment-account-active"
              className={styles.input}
              value={form.isActive ? "active" : "inactive"}
              onChange={(event) => set("isActive", event.target.value === "active")}
            >
              <option value="active">نشط — يظهر للعميل</option>
              <option value="inactive">معطّل — لا يظهر</option>
            </select>
          </div>
        </div>

        {isTransfer ? (
          <div className={styles.field}>
            <Label className={styles.label} htmlFor="payment-account-instructions">
              تعليمات التحويل
            </Label>
            <Input
              id="payment-account-instructions"
              className={styles.input}
              value={form.instructions}
              maxLength={300}
              placeholder="مثال: حوالة من أي مكتب صرافة"
              onChange={(event) => set("instructions", event.target.value)}
            />
          </div>
        ) : null}

        <div className={styles.field}>
          <Label className={styles.label} htmlFor="payment-account-icon">
            أيقونة المحفظة / البنك
          </Label>
          <div className={styles.accountRow} style={{ padding: 0 }}>
            <span className={styles.iconWrap}>
              {preview ? (
                <OptimizedImage
                  src={preview}
                  alt="معاينة الأيقونة"
                  width={48}
                  height={48}
                  className={styles.iconImage}
                />
              ) : null}
            </span>
            <div className={styles.accountBody}>
              <Input
                id="payment-account-icon"
                className={styles.input}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
              />
              <p className={styles.hint}>JPG / PNG / WEBP — بحد أقصى 5 ميجابايت</p>
            </div>
          </div>
        </div>

        {error ? <p className={styles.error} role="alert">{error}</p> : null}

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
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            إلغاء
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
