"use client";

import { BadgeCheck, RefreshCw, Save, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { toast } from "@/hooks/use-toast";
import { toFolderSegment, uploadImage } from "@/lib/upload";

export interface BrandFormValue {
  name: string;
  nameAr: string;
  slug: string;
  logo: string;
}

interface BrandDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  brandForm: BrandFormValue;
  setBrandForm: React.Dispatch<React.SetStateAction<BrandFormValue>>;
  selectedBrand: { id: string; name: string; nameAr: string; slug: string; logo?: string | null } | null;
  isSaving: boolean;
  onSave: () => Promise<void>;
  onReset: () => void;
}

export function BrandDialog({
  isOpen,
  onOpenChange,
  brandForm,
  setBrandForm,
  selectedBrand,
  isSaving,
  onSave,
  onReset,
}: BrandDialogProps) {
  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    const folder = `/brands/${toFolderSegment(brandForm.name || brandForm.slug || "brand")}`;
    toast({ title: "جاري رفع الشعار..." });
    const result = await uploadImage(file, folder);
    if (result.success && result.url) {
      setBrandForm((current) => ({ ...current, logo: result.url as string }));
      toast({ title: "تم رفع الشعار" });
    } else {
      toast({
        title: "تعذّر رفع الشعار",
        description: result.error,
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) onReset();
      }}
    >
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-2xl p-0" dir="rtl">
        <DialogHeader className="border-b border-[var(--z-border)] p-5 pb-4">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--z-primary)]">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--z-accent-soft)] text-[var(--z-accent-strong)]">
              <BadgeCheck className="h-5 w-5" />
            </span>
            {selectedBrand ? "تعديل الماركة" : "إضافة ماركة جديدة"}
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--z-text-muted)]">
            الماركة حقل مستقل واختياري لكل منتج، وتظهر كفلتر داخل الأقسام التي
            تحتوي منتجاتها.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 p-5">
          <div className="flex items-center gap-4 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-3">
            <div className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] text-xl font-bold text-[var(--z-accent-strong)]">
              {brandForm.logo ? (
                <OptimizedImage
                  src={brandForm.logo}
                  alt="شعار الماركة"
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              ) : (
                (brandForm.nameAr || brandForm.name || "؟").trim().charAt(0)
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[var(--z-primary)]">
                {brandForm.nameAr || "اسم الماركة بالعربي"}
              </p>
              <p className="truncate text-xs text-[var(--z-text-subtle)]" dir="ltr">
                {brandForm.slug || "brand-slug"}
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  id="brand-logo-upload"
                  className="hidden"
                  onChange={(event) => {
                    void handleLogoUpload(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById("brand-logo-upload")?.click()}
                  className="h-8 gap-1.5 border-[var(--z-border)] text-xs"
                >
                  <Upload className="h-3.5 w-3.5" />
                  رفع شعار
                </Button>
                {brandForm.logo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setBrandForm((current) => ({ ...current, logo: "" }))
                    }
                    className="h-8 gap-1 text-xs text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                    إزالة
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                الاسم بالعربي *
              </Label>
              <Input
                value={brandForm.nameAr}
                onChange={(event) =>
                  setBrandForm((current) => ({
                    ...current,
                    nameAr: event.target.value,
                  }))
                }
                placeholder="مثال: شانيل"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                الاسم بالإنجليزي *
              </Label>
              <Input
                value={brandForm.name}
                onChange={(event) => {
                  const value = event.target.value;
                  setBrandForm((current) => ({
                    ...current,
                    name: value,
                    slug:
                      current.slug && current.slug !== toFolderSegment(current.name)
                        ? current.slug
                        : toFolderSegment(value, ""),
                  }));
                }}
                placeholder="Chanel"
                dir="ltr"
                className="h-11"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-[var(--z-primary)]">
              الرابط (Slug)
            </Label>
            <Input
              value={brandForm.slug}
              onChange={(event) =>
                setBrandForm((current) => ({
                  ...current,
                  slug: event.target.value,
                }))
              }
              placeholder="chanel"
              dir="ltr"
              className="h-11"
            />
            <p className="text-[11px] text-[var(--z-text-subtle)]">
              يُستخدم في روابط المتجر وفلتر الماركات. حروف لاتينية وأرقام وشرطات
              فقط.
            </p>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--z-border)] pt-4 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1"
              onClick={() => {
                onOpenChange(false);
                onReset();
              }}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              className="h-11 flex-1 gap-2 bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
              onClick={() => void onSave()}
              disabled={isSaving || !brandForm.name.trim() || !brandForm.nameAr.trim()}
            >
              {isSaving ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {selectedBrand ? "حفظ التغييرات" : "إضافة الماركة"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
