"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import { fetchWithAuth } from "@/lib/api-client";
import { generateCaptainEmail } from "@/lib/captain-email";
import { MERCHANT_ROLE_FROZEN } from "@/lib/role-freeze";
import themeStyles from "./admin-theme.module.css";

type AccountRole = "CUSTOMER" | "AGENT" | "DELIVERY_AGENT";

const ROLE_OPTIONS: Array<{ value: AccountRole; label: string }> = [
  { value: "CUSTOMER", label: "عميل" },
  { value: "AGENT", label: "مساعد" },
  { value: "DELIVERY_AGENT", label: "كابتن" },
];

interface AccountCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function AccountCreateDialog({
  open,
  onOpenChange,
  onSuccess,
}: AccountCreateDialogProps) {
  const toast = useLuxuryToast();
  const [role, setRole] = useState<AccountRole>("CUSTOMER");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRole("CUSTOMER");
    setFullName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setPassword("");
    setConfirmPassword("");
  }, [open]);

  const handleGenerateEmail = () => {
    if (!fullName.trim()) {
      toast.warning("أدخل الاسم أولاً", " ثم اضغط توليد البريد.");
      return;
    }
    setEmail(generateCaptainEmail(fullName.trim()));
  };

  const handleSubmit = async () => {
    if (!fullName.trim() || !phone.trim() || !email.trim() || !password) {
      toast.warning("بيانات ناقصة", "أكمل الاسم والهاتف والبريد وكلمة المرور.");
      return;
    }
    if (password !== confirmPassword) {
      toast.warning("التأكيد غير مطابق", "تأكد من تطابق كلمة المرور.");
      return;
    }
    if (password.length < 8) {
      toast.warning("كلمة قصيرة", "استخدم 8 أحرف على الأقل.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetchWithAuth("/api/admin/create-manual-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
          role,
          address: role === "DELIVERY_AGENT" ? address.trim() || null : address.trim() || null,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر إنشاء الحساب");
      toast.success("تم الإنشاء", `تم إنشاء حساب ${role === "DELIVERY_AGENT" ? "كابتن" : role === "AGENT" ? "مساعد" : "عميل"} بنجاح`);
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast.error("خطأ", err instanceof Error ? err.message : "تعذّر إنشاء الحساب");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`max-w-lg ${themeStyles["zadmin-focus"] ?? ""}`}>
        <DialogHeader>
          <DialogTitle>إنشاء حساب جديد</DialogTitle>
          <DialogDescription>
            اختر نوع الحساب ثم أدخل البيانات. التاجر مجمّد مؤقتاً أثناء التطوير.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2" role="group" aria-label="نوع الحساب">
          {ROLE_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={role === option.value ? "default" : "outline"}
              onClick={() => setRole(option.value)}
              className="min-h-10"
            >
              {option.label}
            </Button>
          ))}
          {MERCHANT_ROLE_FROZEN && (
            <Button type="button" variant="outline" disabled className="min-h-10 opacity-60">
              تاجر (مجمّد)
            </Button>
          )}
        </div>

        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="account-name">الاسم الكامل</Label>
            <Input id="account-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-phone">رقم الهاتف</Label>
            <Input id="account-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="account-email">البريد الإلكتروني</Label>
              {role === "DELIVERY_AGENT" && (
                <Button type="button" variant="outline" size="sm" onClick={handleGenerateEmail}>
                  توليد آلي
                </Button>
              )}
            </div>
            <Input id="account-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="account-address">
              {role === "DELIVERY_AGENT" ? "المحافظة" : "العنوان (اختياري)"}
            </Label>
            <Input id="account-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="account-password">كلمة المرور</Label>
              <Input id="account-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-confirm">تأكيد كلمة المرور</Label>
              <Input id="account-confirm" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? "جارٍ الإنشاء…" : "إنشاء الحساب"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
