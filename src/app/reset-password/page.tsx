"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OptimizedImage } from "@/components/ui/optimized-image";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);

    if (!/^(?:[A-HJ-NP-Z2-9]{12}|[a-f0-9]{64})$/.test(token)) {
      setMessage({ ok: false, text: "صيغة الكود غير صالحة" });
      return;
    }
    if (newPassword.length < 12 || newPassword.length > 128) {
      setMessage({
        ok: false,
        text: "كلمة المرور يجب أن تكون بين 12 و128 محرفاً",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ ok: false, text: "كلمتا المرور غير متطابقتين" });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      if (response.ok) {
        setMessage({
          ok: true,
          text: "تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.",
        });
        setToken("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setMessage({
          ok: false,
          text: "تعذّر إتمام العملية. تأكد من الرمز أو اطلب رمزاً جديداً من الإدارة.",
        });
      }
    } catch {
      setMessage({ ok: false, text: "حدث خطأ في الاتصال، حاولي مرة أخرى" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--muted)] px-4 py-10">
      <Card className="w-full max-w-md border-0 shadow-xl">
        <CardHeader className="text-center space-y-3">
          <OptimizedImage
            src="/zeina-logo-header.webp"
            alt="زينة"
            width={600}
            height={200}
            sizes="144px"
            loading="eager"
            className="h-12 w-auto mx-auto object-contain"
          />
          <CardTitle className="flex items-center justify-center gap-2 text-xl">
            <KeyRound className="h-5 w-5 text-[var(--gold-dark)]" />
            إعادة تعيين كلمة المرور
          </CardTitle>
          <p className="text-xs text-[var(--muted-foreground)]">
            انسخ الكود الذي أُرسل إليك بالبريد والصقه هنا، ثم أدخل كلمة المرور الجديدة.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-token">كود إعادة التعيين</Label>
              <Input
                id="reset-token"
                value={token}
                onChange={(e) => setToken(e.target.value.trim())}
                dir="ltr"
                autoComplete="off"
                placeholder="كود من 12 محرفاً"
                maxLength={64}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">كلمة المرور الجديدة</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">تأكيد كلمة المرور</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </div>

            {message && (
              <p
                className={`flex items-start gap-2 text-sm rounded-lg p-3 ${
                  message.ok
                    ? "bg-green-50 text-green-800"
                    : "bg-red-50 text-red-800"
                }`}
              >
                {message.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                {message.text}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "تحديث كلمة المرور"
              )}
            </Button>
            <div className="text-center">
              <Link href="/" className="text-xs text-[var(--muted-foreground)] hover:underline">
                العودة إلى المتجر
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
