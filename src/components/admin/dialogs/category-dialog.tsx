"use client";

import { useMemo } from "react";
import {
  FolderTree,
  RefreshCw,
  Save,
  Upload,
  X,
} from "lucide-react";import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { toast } from "@/hooks/use-toast";
import { toFolderSegment, uploadImage } from "@/lib/upload";

interface CategoryOption {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  parentId?: string | null;
  children?: CategoryOption[];
}

export interface CategoryFormValue {
  name: string;
  nameAr: string;
  slug: string;
  image: string;
  parentId: string;
}

interface CategoryDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  categoryForm: CategoryFormValue;
  setCategoryForm: React.Dispatch<React.SetStateAction<CategoryFormValue>>;
  selectedCategory: CategoryOption | null;
  categories: CategoryOption[];
  isSaving: boolean;
  onSave: () => Promise<void>;
  onReset: () => void;
}

function flattenWithDepth(
  categories: CategoryOption[],
  depth = 0,
): Array<CategoryOption & { depth: number }> {
  return categories.flatMap((category) => [
    { ...category, depth },
    ...flattenWithDepth(category.children || [], depth + 1),
  ]);
}

function collectDescendants(category: CategoryOption): string[] {
  const ids: string[] = [];
  const visit = (item: CategoryOption) => {
    for (const child of item.children || []) {
      ids.push(child.id);
      visit(child);
    }
  };
  visit(category);
  return ids;
}

export function CategoryDialog({
  isOpen,
  onOpenChange,
  categoryForm,
  setCategoryForm,
  selectedCategory,
  categories,
  isSaving,
  onSave,
  onReset,
}: CategoryDialogProps) {
  const options = useMemo(() => flattenWithDepth(categories), [categories]);

  const blockedParentIds = useMemo(() => {
    if (!selectedCategory) return new Set<string>();
    return new Set([selectedCategory.id, ...collectDescendants(selectedCategory)]);
  }, [selectedCategory]);

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;

    const folder = `/categories/${toFolderSegment(
      categoryForm.slug || categoryForm.name || "category",
      "category",
    )}`;

    toast({ title: "جاري رفع الصورة..." });
    const result = await uploadImage(file, folder, {
      ...(selectedCategory ? { categoryId: selectedCategory.id } : {}),
    });
    if (result.success && result.url) {
      setCategoryForm((current) => ({ ...current, image: result.url as string }));
      toast({ title: "تم رفع صورة القسم" });
    } else {
      toast({
        title: "تعذّر رفع الصورة",
        description: result.error,
        variant: "destructive",
      });
    }
  };

  const parent = options.find((option) => option.id === categoryForm.parentId);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) onReset();
      }}
    >
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto rounded-2xl p-0" dir="rtl">
        <DialogHeader className="border-b border-[var(--z-border)] p-5 pb-4">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--z-primary)]">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--z-accent-soft)] text-[var(--z-accent-strong)]">
              <FolderTree className="h-5 w-5" />
            </span>
            {selectedCategory ? "تعديل القسم" : "إضافة قسم جديد"}
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--z-text-muted)]">
            {categoryForm.parentId
              ? "سيُضاف هذا القسم كقسم فرعي داخل القسم المحدد، ويمكنك إضافة أقسام فرعية بلا حدود."
              : "أنشئ قسماً رئيسياً، أو اختر قسماً أباً لإضافته كقسم فرعي."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 p-5">
          {/* معاينة الصورة */}
          <div className="relative aspect-[16/7] overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)]">
            {categoryForm.image ? (
              <>
                <OptimizedImage
                  src={categoryForm.image}
                  alt="معاينة صورة القسم"
                  fill
                  sizes="(max-width: 767px) 90vw, 560px"
                  className="object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCategoryForm((current) => ({ ...current, image: "" }))
                  }
                  aria-label="إزالة صورة القسم"
                  className="absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-rose-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(135deg, #2f3b33 0%, #5c6b50 55%, #c9a962 160%)",
                }}
              >
                <span className="absolute -bottom-6 left-4 text-[110px] font-black leading-none text-white/15">
                  {(categoryForm.nameAr || "؟").trim().charAt(0)}
                </span>
                <span className="absolute inset-0 grid place-items-center text-sm font-medium text-white/80">
                  صورة القسم اختيارية
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              id="category-image-upload"
              className="hidden"
              onChange={(event) => {
                void handleImageUpload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => document.getElementById("category-image-upload")?.click()}
              className="h-10 flex-1 gap-2 border-[var(--z-border)] text-sm"
            >
              <Upload className="h-4 w-4" />
              رفع صورة
            </Button>
            <Input
              value={categoryForm.image}
              onChange={(event) =>
                setCategoryForm((current) => ({
                  ...current,
                  image: event.target.value,
                }))
              }
              placeholder="أو الصق رابط صورة"
              className="h-10 flex-[1.4] text-sm"
              dir="ltr"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                الاسم بالعربي *
              </Label>
              <Input
                value={categoryForm.nameAr}
                onChange={(event) =>
                  setCategoryForm((current) => ({
                    ...current,
                    nameAr: event.target.value,
                  }))
                }
                placeholder="عطور"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                الاسم بالإنجليزي *
              </Label>
              <Input
                value={categoryForm.name}
                onChange={(event) => {
                  const value = event.target.value;
                  setCategoryForm((current) => ({
                    ...current,
                    name: value,
                    slug:
                      !current.slug || current.slug === toFolderSegment(current.name)
                        ? toFolderSegment(value, "")
                        : current.slug,
                  }));
                }}
                placeholder="Perfumes"
                dir="ltr"
                className="h-11"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-[var(--z-primary)]">
              القسم الأب
            </Label>
            <Select
              value={categoryForm.parentId || "root"}
              onValueChange={(value) =>
                setCategoryForm((current) => ({
                  ...current,
                  parentId: value === "root" ? "" : value,
                }))
              }
            >
              <SelectTrigger className="h-11 border-[var(--z-border)] bg-[var(--z-surface)]">
                <SelectValue placeholder="قسم رئيسي" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="root">قسم رئيسي (بدون أب)</SelectItem>
                {options
                  .filter((option) => !blockedParentIds.has(option.id))
                  .map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      <span style={{ paddingInlineStart: option.depth * 14 }}>
                        {option.depth > 0 ? "↳ " : ""}
                        {option.nameAr}
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-relaxed text-[var(--z-text-subtle)]">
              {parent
                ? `المسار: ${parent.nameAr} ← ${categoryForm.nameAr || "قسم جديد"}`
                : "الحد الأقصى للتداخل غير محدود. يمكنك إضافة أقسام فرعية من بطاقة القسم مباشرة."}
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-[var(--z-primary)]">
              الرابط (Slug)
            </Label>
            <Input
              value={categoryForm.slug}
              onChange={(event) =>
                setCategoryForm((current) => ({
                  ...current,
                  slug: event.target.value,
                }))
              }
              placeholder="perfumes"
              dir="ltr"
              className="h-11"
            />
            <p className="text-[11px] text-[var(--z-text-subtle)]">
              حروف لاتينية وأرقام وشرطات فقط. يُستخدم في رابط الصفحة ومجلد
              الصور: /category/{categoryForm.slug || "..."}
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
              disabled={isSaving || !categoryForm.name.trim() || !categoryForm.nameAr.trim()}
            >
              {isSaving ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {selectedCategory ? "حفظ التغييرات" : "إضافة القسم"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
