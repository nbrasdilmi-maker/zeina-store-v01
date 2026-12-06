"use client";
import { getAuthToken } from "@/lib/client-session";

import { useEffect, useMemo, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { OptimizedImage } from "@/components/ui/optimized-image";
import {
  Upload,
  X,
  Image as ImageIcon,
  Plus,
  Save,
  RefreshCw,
  Tag,
  Palette,
  Package,
  Sparkles,
  BadgeCheck,
  Star,
  Video,
  FolderTree,
  CheckCircle2,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  toFolderSegment,
  uploadImage,
  uploadVideo,
} from "@/lib/upload";

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string | null;
  parentId?: string | null;
  children?: Category[];
}

interface Brand {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  logo?: string | null;
}

interface Product {
  id: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  price: number;
  originalPrice?: number | null;
  mainImage: string;
  images?: string;
  stock: number;
  sku?: string;
  isActive: boolean;
  isFeatured: boolean;
  categoryId?: string | null;
  brandId?: string | null;
  // L3: الخادم يعيد Json (مصفوفة/كائن) أو نصاً قديماً — كلاهما مقبول هنا.
  colors?: string | unknown[] | Record<string, unknown> | null;
  sizes?: string | unknown[] | Record<string, unknown> | null;
  videoUrl?: string;
  featuresAr?: string;
  usageAr?: string;
  ingredientsAr?: string;
  inStock?: boolean;
  estimatedDays?: number;
}

interface ProductFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  brands?: Brand[];
  selectedProduct?: Product | null;
  defaultCategoryId?: string;
  userId: string;
  isSaving?: boolean;
  onSave: (data: unknown) => Promise<void>;
}

function parseImages(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function uniqueImages(images: string[]): string[] {
  return [...new Set(images.filter(Boolean))];
}

function categoryOptions(input: Category[]): Array<Category & { depth: number }> {
  const childrenMap = new Map<string | null, Category[]>();
  for (const category of input) {
    const key = category.parentId || null;
    const list = childrenMap.get(key) || [];
    list.push(category);
    childrenMap.set(key, list);
  }

  const result: Array<Category & { depth: number }> = [];
  const seen = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    for (const category of childrenMap.get(parentId) || []) {
      if (seen.has(category.id)) continue;
      seen.add(category.id);
      result.push({ ...category, depth });
      visit(category.id, depth + 1);
    }
  };
  visit(null, 0);
  for (const category of input) {
    if (!seen.has(category.id)) {
      seen.add(category.id);
      result.push({ ...category, depth: 0 });
    }
  }
  return result;
}

function categoryChain(
  categoryId: string,
  options: Array<Category & { depth: number }>,
): Array<Category & { depth: number }> {
  const chain: Array<Category & { depth: number }> = [];
  let current = options.find((category) => category.id === categoryId);
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    chain.unshift(current);
    guard.add(current.id);
    current = current.parentId
      ? options.find((category) => category.id === current?.parentId)
      : undefined;
  }
  return chain;
}

export function ProductFormDialog({
  isOpen,
  onClose,
  categories,
  brands = [],
  selectedProduct,
  defaultCategoryId,
  userId,
  isSaving = false,
  onSave,
}: ProductFormDialogProps) {
  const [form, setForm] = useState({
    name: "",
    nameAr: "",
    description: "",
    descriptionAr: "",
    price: "",
    originalPrice: "",
    mainImage: "",
    stock: "",
    categoryId: "",
    brandId: "",
    isFeatured: false,
    isActive: true,
    colors: "",
    images: "[]",
    inStock: true,
    estimatedDays: "",
    sizes: "",
    videoUrl: "",
    featuresAr: "",
    usageAr: "",
    ingredientsAr: "",
  });

  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiSources, setAiSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [selectedColors, setSelectedColors] = useState<unknown[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#000000");
  const [newSizeInput, setNewSizeInput] = useState("");

  const options = useMemo(() => categoryOptions(categories), [categories]);
  const galleryImages = useMemo(() => parseImages(form.images), [form.images]);
  const selectedCategory = options.find((category) => category.id === form.categoryId);
  const selectedBrand = brands.find((brand) => brand.id === form.brandId);
  const chain = form.categoryId ? categoryChain(form.categoryId, options) : [];

  const folderPath = useMemo(() => {
    const categorySegments = chain.map((category) =>
      toFolderSegment(category.slug || category.name, "category"),
    );
    const productSegment = toFolderSegment(form.name || "product", "product");
    return `/products/${[...(categorySegments.length ? categorySegments : ["uncategorized"]), productSegment].join("/")}`;
  }, [chain, form.name]);

  useEffect(() => {
    if (!isOpen) return;
    setAiSources([]);

    if (selectedProduct) {
      const images = uniqueImages([
        selectedProduct.mainImage,
        ...parseImages(selectedProduct.images),
      ]);
      setForm({
        name: selectedProduct.name,
        nameAr: selectedProduct.nameAr,
        description: selectedProduct.description || "",
        descriptionAr: selectedProduct.descriptionAr || "",
        price: selectedProduct.price.toString(),
        originalPrice: selectedProduct.originalPrice?.toString() || "",
        mainImage: selectedProduct.mainImage,
        stock: selectedProduct.stock.toString(),
        categoryId: selectedProduct.categoryId || "",
        brandId: selectedProduct.brandId || "",
        isFeatured: selectedProduct.isFeatured,
        isActive: selectedProduct.isActive,
        colors:
          typeof selectedProduct.colors === "string"
            ? selectedProduct.colors
            : selectedProduct.colors
              ? JSON.stringify(selectedProduct.colors)
              : "",
        images: JSON.stringify(images),
        inStock: selectedProduct.inStock ?? true,
        estimatedDays: selectedProduct.estimatedDays?.toString() || "",
        sizes:
          typeof selectedProduct.sizes === "string"
            ? selectedProduct.sizes
            : selectedProduct.sizes
              ? JSON.stringify(selectedProduct.sizes)
              : "",
        videoUrl: selectedProduct.videoUrl || "",
        featuresAr: selectedProduct.featuresAr || "",
        usageAr: selectedProduct.usageAr || "",
        ingredientsAr: selectedProduct.ingredientsAr || "",
      });

      try {
        setSelectedColors(
          selectedProduct.colors
            ? typeof selectedProduct.colors === "string"
              ? JSON.parse(selectedProduct.colors)
              : selectedProduct.colors
            : [],
        );
      } catch {
        setSelectedColors([]);
      }

      try {
        const parsedSizes = selectedProduct.sizes
          ? typeof selectedProduct.sizes === "string"
            ? JSON.parse(selectedProduct.sizes)
            : selectedProduct.sizes
          : [];
        setSelectedSizes(Array.isArray(parsedSizes) ? parsedSizes : []);
      } catch {
        setSelectedSizes(
          typeof selectedProduct.sizes === "string" && selectedProduct.sizes
            ? [selectedProduct.sizes]
            : [],
        );
      }
    } else {
      setForm({
        name: "",
        nameAr: "",
        description: "",
        descriptionAr: "",
        price: "",
        originalPrice: "",
        mainImage: "",
        stock: "",
        categoryId: defaultCategoryId || "",
        brandId: "",
        isFeatured: false,
        isActive: true,
        colors: "",
        images: "[]",
        inStock: true,
        estimatedDays: "",
        sizes: "",
        videoUrl: "",
        featuresAr: "",
        usageAr: "",
        ingredientsAr: "",
      });
      setSelectedColors([]);
      setSelectedSizes([]);
      setNewColorName("");
      setNewSizeInput("");
    }
  }, [isOpen, selectedProduct, defaultCategoryId]);

  const updateForm = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
  };

  const handleAddNewColor = () => {
    if (!newColorName.trim()) return;
    const color = { name: newColorName.trim(), hex: newColorHex };
    const updated = [...selectedColors, color];
    setSelectedColors(updated);
    updateForm({ colors: JSON.stringify(updated) });
    setNewColorName("");
  };

  const toggleColor = (color: { name: string; hex: string }) => {
    const isSelected = selectedColors.some((item) => {
      if (typeof item === "string") return item === color.name;
      return (item as { name?: string }).name === color.name;
    });
    const updated = isSelected
      ? selectedColors.filter((item) =>
          typeof item === "string"
            ? item !== color.name
            : (item as { name?: string }).name !== color.name,
        )
      : [...selectedColors, color];
    setSelectedColors(updated);
    updateForm({ colors: JSON.stringify(updated) });
  };

  const toggleSize = (size: string) => {
    const updated = selectedSizes.includes(size)
      ? selectedSizes.filter((item) => item !== size)
      : [...selectedSizes, size];
    setSelectedSizes(updated);
    updateForm({ sizes: JSON.stringify(updated) });
  };

  const handleAddNewSize = () => {
    const size = newSizeInput.trim();
    if (!size || selectedSizes.includes(size)) return;
    const updated = [...selectedSizes, size];
    setSelectedSizes(updated);
    updateForm({ sizes: JSON.stringify(updated) });
    setNewSizeInput("");
  };

  const handleMultipleImagesUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (files.length === 0) return;

    if (!form.categoryId) {
      toast({
        title: "اختر القسم أولاً",
        description: "يُحفظ كل منتج داخل مجلد قسمه وقسمه الفرعي.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingImages(true);
    const currentImages = uniqueImages([form.mainImage, ...parseImages(form.images)]);
    const uploaded: string[] = [];
    let failed = 0;

    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        failed += 1;
        toast({
          title: "صورة كبيرة",
          description: `${file.name}: الحد الأقصى 5 ميجابايت`,
          variant: "destructive",
        });
        continue;
      }
      const result = await uploadImage(file, folderPath, {
        ...(selectedProduct ? { productId: selectedProduct.id } : {}),
        ...(form.categoryId ? { categoryId: form.categoryId } : {}),
      });
      if (result.success && result.url) {
        uploaded.push(result.url);
      } else {
        failed += 1;
        toast({
          title: "تعذّر رفع الصورة",
          description: `${file.name}: ${result.error || "خطأ غير معروف"}`,
          variant: "destructive",
        });
      }
    }

    const nextImages = uniqueImages([...currentImages, ...uploaded]);
    setForm((current) => ({
      ...current,
      images: JSON.stringify(nextImages),
      mainImage: current.mainImage || uploaded[0] || "",
    }));

    setIsUploadingImages(false);
    if (uploaded.length > 0) {
      toast({
        title: "تم رفع الصور",
        description: `أُضيفت ${uploaded.length} صورة إلى ${folderPath}`,
      });
    }
    if (uploaded.length === 0 && failed === 0) {
      toast({
        title: "لم يتم اختيار صور",
        description: "اختر صوراً بصيغة JPG أو PNG أو WebP.",
        variant: "destructive",
      });
    }
  };

  const removeImage = (url: string) => {
    setForm((current) => {
      const next = parseImages(current.images).filter((image) => image !== url);
      const nextMain =
        current.mainImage === url ? next[0] || "" : current.mainImage;
      return { ...current, images: JSON.stringify(next), mainImage: nextMain };
    });
  };

  const setAsMainImage = (url: string) => {
    setForm((current) => {
      const next = uniqueImages([url, ...parseImages(current.images)]);
      return { ...current, mainImage: url, images: JSON.stringify(next) };
    });
  };

  const handleVideoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!form.categoryId) {
      toast({
        title: "اختر القسم أولاً",
        description: "يُحفظ الفيديو داخل مجلد المنتج داخل قسمه.",
        variant: "destructive",
      });
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      toast({
        title: "فيديو كبير",
        description: "الحد الأقصى للفيديو 50 ميجابايت.",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingVideo(true);
    const result = await uploadVideo(file, folderPath, {
      ...(selectedProduct ? { productId: selectedProduct.id } : {}),
      ...(form.categoryId ? { categoryId: form.categoryId } : {}),
    });
    setIsUploadingVideo(false);

    if (result.success && result.url) {
      updateForm({ videoUrl: result.url });
      toast({ title: "تم رفع الفيديو" });
    } else {
      toast({
        title: "تعذّر رفع الفيديو",
        description: result.error,
        variant: "destructive",
      });
    }
  };

  const handleAIGenerate = async () => {
    if (!form.mainImage) {
      toast({
        title: "صورة رئيسية مطلوبة",
        description: "ارفع صورة أولاً ثم أعد المحاولة.",
        variant: "destructive",
      });
      return;
    }
    if (!form.categoryId) {
      toast({
        title: "القسم مطلوب",
        description: "اختر القسم أولاً لمساعدة الذكاء الاصطناعي.",
        variant: "destructive",
      });
      return;
    }

    setIsGeneratingAI(true);
    setAiSources([]);
    try {
      const token = getAuthToken();
      const response = await fetch("/api/ai/generate-product-details", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          imageUrl: form.mainImage,
          categoryNameAr: selectedCategory?.nameAr || "",
        }),
      });

      const data = await response.json();
      if (!data.success) throw new Error(data.error || "فشل التوليد");
      const aiData = data.data;

      setForm((current) => ({
        ...current,
        nameAr: aiData.nameAr || current.nameAr,
        name: aiData.nameEn || current.name,
        descriptionAr: aiData.descriptionAr || current.descriptionAr,
        description: aiData.descriptionEn || current.description,
        featuresAr: aiData.featuresAr || current.featuresAr,
        usageAr: aiData.usageAr || current.usageAr,
        ingredientsAr: aiData.ingredientsAr || current.ingredientsAr,
      }));

      setAiSources(
        Array.isArray(aiData.sources)
          ? aiData.sources.filter(
              (s: unknown): s is { title: string; uri: string } =>
                !!s &&
                typeof (s as { uri?: unknown }).uri === "string" &&
                ((s as { uri: string }).uri.startsWith("http://") ||
                  (s as { uri: string }).uri.startsWith("https://")),
            )
          : [],
      );

      toast({
        title: "تم التوليد",
        description: "راجع البيانات المقترحة وعدّلها قبل الحفظ.",
      });
    } catch (error) {
      toast({
        title: "تعذّر التوليد",
        description:
          error instanceof Error ? error.message : "فشل الاتصال بالذكاء الاصطناعي",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleSave = async () => {
    if (!form.name || !form.nameAr || !form.price || !form.mainImage) {
      toast({
        title: "بيانات ناقصة",
        description: "اسم المنتج بالعربي والإنجليزي والسعر والصورة الرئيسية مطلوبة.",
        variant: "destructive",
      });
      return;
    }
    if (!form.categoryId) {
      toast({
        title: "القسم مطلوب",
        description: "اختر القسم أو القسم الفرعي قبل حفظ المنتج.",
        variant: "destructive",
      });
      return;
    }

    const images = uniqueImages([form.mainImage, ...parseImages(form.images)]);
    const bodyToSave = {
      ...form,
      brandId: form.brandId || null,
      images: JSON.stringify(images),
      price: Number.parseFloat(form.price),
      originalPrice: form.originalPrice
        ? Number.parseFloat(form.originalPrice)
        : null,
      stock: Number.parseInt(form.stock) || 0,
      estimatedDays: form.estimatedDays
        ? Number.parseInt(form.estimatedDays)
        : null,
      agentId: userId,
      ...(selectedProduct ? { id: selectedProduct.id } : {}),
    };

    await onSave(bodyToSave);
  };

  const uploading = isUploadingImages || isUploadingVideo;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[95vh] max-w-4xl overflow-y-auto rounded-2xl p-0"
        dir="rtl"
      >
        <DialogHeader className="sticky top-0 z-10 border-b border-[var(--z-border)] bg-[var(--z-surface)]/95 p-5 pb-4 backdrop-blur">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--z-primary)]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--z-accent-soft)] text-[var(--z-accent-strong)]">
              <Package className="h-5 w-5" />
            </span>
            {selectedProduct ? "تعديل المنتج" : "إضافة منتج جديد"}
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--z-text-muted)]">
            رتّب المنتج: القسم ← القسم الفرعي ← الماركة (اختيارية) ← الصور
            والفيديو. يُحفظ كل ملف داخل مجلد المنتج تلقائياً.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-7 p-5 sm:p-6">
          {/* ===== 1. التنظيم ===== */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--z-border)] pb-2">
              <FolderTree className="h-5 w-5 text-[var(--z-accent-strong)]" />
              <h3 className="font-bold text-[var(--z-primary)]">التنظيم</h3>
              <Badge
                variant="outline"
                className="mr-auto border-[var(--z-border-gold)] text-[10px] text-[var(--z-accent-strong)]"
              >
                خطوة 1
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  القسم أو القسم الفرعي *
                </Label>
                <Select
                  value={form.categoryId}
                  onValueChange={(value) => updateForm({ categoryId: value })}
                >
                  <SelectTrigger className="h-11 border-[var(--z-border)] bg-[var(--z-surface)]">
                    <SelectValue placeholder="اختر القسم" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.length === 0 ? (
                      <SelectItem value="__none__" disabled>
                        لا توجد أقسام — أنشئ قسماً أولاً
                      </SelectItem>
                    ) : (
                      options.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          <span style={{ paddingInlineStart: category.depth * 14 }}>
                            {category.depth > 0 ? "↳ " : ""}
                            {category.nameAr}
                          </span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-[var(--z-text-subtle)]">
                  اختر القسم الفرعي مباشرة عند الحاجة؛ يدعم النظام أي عدد من
                  المستويات.
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  الماركة (اختيارية)
                </Label>
                <Select
                  value={form.brandId || "none"}
                  onValueChange={(value) =>
                    updateForm({ brandId: value === "none" ? "" : value })
                  }
                  disabled={brands.length === 0}
                >
                  <SelectTrigger className="h-11 border-[var(--z-border)] bg-[var(--z-surface)]">
                    <SelectValue placeholder="بدون ماركة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون ماركة</SelectItem>
                    {brands.map((brand) => (
                      <SelectItem key={brand.id} value={brand.id}>
                        {brand.nameAr}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-[var(--z-text-subtle)]">
                  {brands.length === 0
                    ? "لا توجد ماركات بعد — أضفها من صفحة الكتالوج."
                    : "تظهر الماركة كفلتر داخل القسم الحالي في المتجر."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  اسم المنتج بالعربي *
                </Label>
                <Input
                  value={form.nameAr}
                  onChange={(event) => updateForm({ nameAr: event.target.value })}
                  placeholder="مثال: عطر الليل الذهبي"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  اسم المنتج بالإنجليزي *
                </Label>
                <Input
                  value={form.name}
                  onChange={(event) => updateForm({ name: event.target.value })}
                  placeholder="Golden Night Perfume"
                  className="h-11"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] px-3 py-2 text-[11px] text-[var(--z-text-muted)]">
              <CheckCircle2
                className={`h-4 w-4 ${form.categoryId ? "text-emerald-600" : "text-[var(--z-text-subtle)]"}`}
              />
              <span>{selectedCategory ? selectedCategory.nameAr : "لم يُختر قسم"}</span>
              <span className="text-[var(--z-text-subtle)]">/</span>
              <BadgeCheck
                className={`h-4 w-4 ${selectedBrand ? "text-emerald-600" : "text-[var(--z-text-subtle)]"}`}
              />
              <span>{selectedBrand ? selectedBrand.nameAr : "بدون ماركة"}</span>
              <span className="mr-auto truncate font-mono text-[10px] text-[var(--z-text-subtle)]" dir="ltr">
                {folderPath}
              </span>
            </div>
          </section>

          {/* ===== 2. الوسائط ===== */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--z-border)] pb-2">
              <ImageIcon className="h-5 w-5 text-[var(--z-accent-strong)]" />
              <h3 className="font-bold text-[var(--z-primary)]">الصور والفيديو</h3>
              <Badge
                variant="outline"
                className="mr-auto border-[var(--z-border-gold)] text-[10px] text-[var(--z-accent-strong)]"
              >
                خطوة 2
              </Badge>
            </div>

            {!form.categoryId && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                اختر القسم أولاً لتفعيل الرفع المنظم داخل مجلد القسم.
              </p>
            )}

            {form.mainImage ? (
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)]">
                <OptimizedImage
                  src={form.mainImage}
                  alt="الصورة الرئيسية"
                  fill
                  sizes="(max-width: 767px) 90vw, 760px"
                  className="object-cover"
                />
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                  <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                  الصورة الرئيسية
                </span>
              </div>
            ) : (
              <div className="grid aspect-[16/8] place-items-center rounded-2xl border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface-muted)] text-center">
                <div>
                  <ImageIcon className="mx-auto h-9 w-9 text-[var(--z-text-subtle)]" />
                  <p className="mt-2 text-sm font-medium text-[var(--z-text-muted)]">
                    لا توجد صورة رئيسية بعد
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--z-text-subtle)]">
                    ارفع صوراً ثم اختر النجمة لتعيين الصورة الرئيسية
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                id="product-images-upload"
                className="hidden"
                onChange={(event) => void handleMultipleImagesUpload(event)}
                disabled={isUploadingImages}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => document.getElementById("product-images-upload")?.click()}
                disabled={!form.categoryId || isUploadingImages}
                className="h-11 flex-1 gap-2 border-[var(--z-accent)] text-[var(--z-accent-strong)]"
              >
                {isUploadingImages ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                رفع صور (غير محدودة)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleAIGenerate()}
                disabled={!form.mainImage || !form.categoryId || isGeneratingAI}
                className="h-11 gap-2 border-[var(--z-border-gold)] bg-gradient-to-r from-[var(--z-accent-soft)] to-transparent text-[var(--z-accent-strong)]"
              >
                {isGeneratingAI ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                توليد التفاصيل
              </Button>
            </div>
            <p className="text-[11px] text-[var(--z-text-subtle)]">
              الصور: JPG / PNG / WebP، بحد أقصى 5 ميجابايت لكل صورة. الصورة
              الأولى تُعيّن رئيسية تلقائياً ويمكن تغييرها.
            </p>

            {aiSources.length > 0 && (
              <div className="rounded-xl border border-[var(--z-border-gold)] bg-[var(--z-accent-soft)] p-3">
                <p className="mb-1.5 text-[11px] font-medium text-[var(--z-accent-strong)]">
                  مصادر ويب مقترحة للمراجعة قبل الاعتماد:
                </p>
                <ul className="space-y-1">
                  {aiSources.map((source) => (
                    <li key={source.uri} className="truncate">
                      <a
                        href={source.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[var(--z-text-muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--z-accent-strong)]"
                      >
                        {source.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {galleryImages.length > 0 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {galleryImages.map((image, index) => {
                  const isMain = image === form.mainImage;
                  return (
                    <div
                      key={`${image}-${index}`}
                      className={`group relative aspect-square overflow-hidden rounded-xl border-2 bg-[var(--z-surface-muted)] ${
                        isMain
                          ? "border-[var(--z-accent-strong)]"
                          : "border-transparent"
                      }`}
                    >
                      <OptimizedImage
                        src={image}
                        alt={`صورة المنتج ${index + 1}`}
                        fill
                        sizes="(max-width: 767px) 33vw, 140px"
                        className="object-cover"
                      />
                      <div className="absolute inset-x-1 top-1 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setAsMainImage(image)}
                          aria-label={isMain ? "الصورة الرئيسية" : "تعيين كصورة رئيسية"}
                          className={`grid h-7 w-7 place-items-center rounded-full border border-white/30 backdrop-blur transition ${
                            isMain
                              ? "bg-[var(--z-accent-strong)] text-[var(--z-primary)]"
                              : "bg-black/30 text-white hover:bg-black/50"
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${isMain ? "fill-current" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(image)}
                          aria-label="إزالة الصورة"
                          className="grid h-7 w-7 place-items-center rounded-full bg-black/30 text-white backdrop-blur transition hover:bg-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {isMain && (
                        <span className="absolute inset-x-1 bottom-1 rounded-md bg-[var(--z-accent-strong)] py-0.5 text-center text-[9px] font-bold text-[var(--z-primary)]">
                          رئيسية
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--z-surface)] text-[var(--z-accent-strong)]">
                    <Video className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--z-primary)]">
                      فيديو المنتج (اختياري)
                    </p>
                    <p className="text-[11px] text-[var(--z-text-muted)]">
                      فيديو واحد MP4 أو WebM بحد أقصى 50 ميجابايت.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    id="product-video-upload"
                    className="hidden"
                    onChange={(event) => {
                      void handleVideoUpload(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                    disabled={isUploadingVideo}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => document.getElementById("product-video-upload")?.click()}
                    disabled={!form.categoryId || isUploadingVideo}
                    className="h-9 gap-1.5 border-[var(--z-border)] text-xs"
                  >
                    {isUploadingVideo ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {form.videoUrl ? "تغيير الفيديو" : "رفع فيديو"}
                  </Button>
                  {form.videoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => updateForm({ videoUrl: "" })}
                      className="h-9 gap-1 text-xs text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                      إزالة
                    </Button>
                  )}
                </div>
              </div>
              {form.videoUrl && (
                <div className="mt-3 overflow-hidden rounded-xl border border-[var(--z-border)] bg-black">
                  <video
                    src={form.videoUrl}
                    controls
                    preload="metadata"
                    className="max-h-64 w-full"
                  />
                </div>
              )}
            </div>
          </section>

          {/* ===== 3. البيانات الأساسية ===== */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--z-border)] pb-2">
              <Tag className="h-5 w-5 text-[var(--z-accent-strong)]" />
              <h3 className="font-bold text-[var(--z-primary)]">البيانات الأساسية</h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  السعر (ر.ي) *
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(event) => updateForm({ price: event.target.value })}
                  placeholder="299"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  السعر قبل الخصم
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={form.originalPrice}
                  onChange={(event) =>
                    updateForm({ originalPrice: event.target.value })
                  }
                  placeholder="450"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  الكمية المتوفرة
                </Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  value={form.stock}
                  onChange={(event) => updateForm({ stock: event.target.value })}
                  placeholder="10"
                  className="h-11"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  الوصف بالعربي
                </Label>
                <Textarea
                  value={form.descriptionAr}
                  onChange={(event) =>
                    updateForm({ descriptionAr: event.target.value })
                  }
                  rows={3}
                  placeholder="وصف المنتج..."
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  الوصف بالإنجليزي
                </Label>
                <Textarea
                  value={form.description}
                  onChange={(event) =>
                    updateForm({ description: event.target.value })
                  }
                  rows={3}
                  placeholder="Product description..."
                />
              </div>
            </div>
          </section>

          {/* ===== 4. المواصفات ===== */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--z-border)] pb-2">
              <Palette className="h-5 w-5 text-[var(--z-accent-strong)]" />
              <h3 className="font-bold text-[var(--z-primary)]">
                المواصفات والمحتوى
              </h3>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                الألوان المتوفرة
              </Label>
              <div className="flex flex-wrap gap-2">
                {[
                  { name: "أحمر", hex: "#ef4444" },
                  { name: "أزرق", hex: "#3b82f6" },
                  { name: "أخضر", hex: "#22c55e" },
                  { name: "أسود", hex: "#000000" },
                  { name: "أبيض", hex: "#ffffff" },
                  { name: "ذهبي", hex: "#eab308" },
                  { name: "فضي", hex: "#94a3b8" },
                  { name: "وردي", hex: "#ec4899" },
                  { name: "بنفسجي", hex: "#a855f7" },
                  { name: "بني", hex: "#8B4513" },
                  { name: "رمادي", hex: "#6b7280" },
                  { name: "برتقالي", hex: "#f97316" },
                ].map((color) => {
                  const isSelected = selectedColors.some((item) =>
                    typeof item === "string"
                      ? item === color.name
                      : (item as { name?: string }).name === color.name,
                  );
                  return (
                    <button
                      key={color.name}
                      type="button"
                      onClick={() => toggleColor(color)}
                      aria-pressed={isSelected}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] transition ${
                        isSelected
                          ? "border-[var(--z-accent-strong)] bg-[var(--z-accent-soft)] text-[var(--z-primary)]"
                          : "border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-text-muted)]"
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: color.hex }}
                      />
                      {color.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={newColorName}
                  onChange={(event) => setNewColorName(event.target.value)}
                  placeholder="لون مخصص (مثال: عنابي)"
                  className="h-10 flex-1 text-sm"
                />
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(event) => setNewColorHex(event.target.value)}
                  aria-label="اختيار لون مخصص"
                  className="h-10 w-12 cursor-pointer rounded-lg border border-[var(--z-border)] bg-[var(--z-surface)] p-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddNewColor}
                  className="h-10 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  إضافة لون
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <Label className="text-sm font-semibold text-[var(--z-primary)]">
                المقاسات / الأحجام
              </Label>
              <div className="flex flex-wrap gap-2">
                {["S", "M", "L", "XL", "XXL", "30ml", "50ml", "100ml"].map(
                  (size) => (
                    <Badge
                      key={size}
                      variant={selectedSizes.includes(size) ? "default" : "outline"}
                      onClick={() => toggleSize(size)}
                      className={`cursor-pointer px-3 py-1.5 text-xs ${
                        selectedSizes.includes(size)
                          ? "bg-[var(--z-primary)] text-white"
                          : "border-[var(--z-border)] text-[var(--z-text-muted)]"
                      }`}
                    >
                      {size}
                    </Badge>
                  ),
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={newSizeInput}
                  onChange={(event) => setNewSizeInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleAddNewSize();
                    }
                  }}
                  placeholder="مقاس جديد (مثال: 3XL)"
                  className="h-10 flex-1 text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddNewSize}
                  className="h-10 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  إضافة مقاس
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  المميزات
                </Label>
                <Textarea
                  value={form.featuresAr}
                  onChange={(event) => updateForm({ featuresAr: event.target.value })}
                  rows={3}
                  placeholder="مميزات المنتج..."
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  طريقة الاستخدام
                </Label>
                <Textarea
                  value={form.usageAr}
                  onChange={(event) => updateForm({ usageAr: event.target.value })}
                  rows={3}
                  placeholder="طريقة الاستخدام..."
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold text-[var(--z-primary)]">
                  المكونات
                </Label>
                <Textarea
                  value={form.ingredientsAr}
                  onChange={(event) =>
                    updateForm({ ingredientsAr: event.target.value })
                  }
                  rows={3}
                  placeholder="مكونات المنتج..."
                />
              </div>
            </div>
          </section>

          {/* ===== 5. الإعدادات ===== */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--z-border)] pb-2">
              <Package className="h-5 w-5 text-[var(--z-accent-strong)]" />
              <h3 className="font-bold text-[var(--z-primary)]">الإعدادات</h3>
            </div>

            <div className="flex flex-wrap gap-5 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Switch
                  checked={form.isFeatured}
                  onCheckedChange={(checked) => updateForm({ isFeatured: checked })}
                />
                منتج مميز
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) => updateForm({ isActive: checked })}
                />
                نشط وظاهر في المتجر
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Switch
                  checked={form.inStock}
                  onCheckedChange={(checked) =>
                    updateForm({
                      inStock: checked,
                      estimatedDays: checked ? "" : form.estimatedDays || "14",
                    })
                  }
                />
                متوفر في المخزن
              </label>
            </div>

            {!form.inStock && (
              <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3">
                <Label className="text-sm font-medium text-orange-800">
                  مدة التوصيل المتوقعة (بالأيام)
                </Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  value={form.estimatedDays}
                  onChange={(event) =>
                    updateForm({ estimatedDays: event.target.value })
                  }
                  placeholder="14"
                  className="h-10 bg-white"
                />
              </div>
            )}
          </section>

          {/* ===== أزرار الحفظ ===== */}
          <div className="sticky bottom-0 flex flex-col gap-2 border-t border-[var(--z-border)] bg-[var(--z-surface)]/95 py-3 backdrop-blur sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-11 flex-1"
            >
              إلغاء
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={isSaving || uploading}
              className="h-11 flex-1 gap-2 bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
            >
              {isSaving ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {selectedProduct ? "حفظ التغييرات" : "إضافة المنتج"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
