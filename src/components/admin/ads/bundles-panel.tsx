"use client";

import { useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ImagePlus,
  Loader2,
  Pencil,
  Trash2,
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
import { OptimizedImage } from "@/components/ui/optimized-image";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { fetchWithAuth } from "@/lib/api-client";
import { uploadImage } from "@/lib/upload";
import styles from "./ads-manager.module.css";

export interface BundleItem {
  id: string;
  titleAr: string;
  descriptionAr?: string | null;
  image?: string | null;
  videoUrl?: string | null;
  price?: number | null;
  originalPrice?: number | null;
  isActive: boolean;
  archived: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  durationType?: string | null;
  durationValue?: number | null;
  discountPercent?: number | null;
  items: Array<{
    productId: string;
    isPrimary?: boolean;
    product: { id: string; nameAr: string; mainImage: string; price: number };
  }>;
}

type Form = {
  titleAr: string;
  descriptionAr: string;
  image: string;
  price: string;
  originalPrice: string;
  durationType: string;
  durationValue: string;
  discountPercent: string;
  mainProductId: string;
  productIds: string[];
};

const EMPTY: Form = {
  titleAr: "",
  descriptionAr: "",
  image: "",
  price: "",
  originalPrice: "",
  durationType: "DAILY",
  durationValue: "7",
  discountPercent: "10",
  mainProductId: "",
  productIds: [],
};

export function BundlesPanel({
  offers,
  onRefresh,
}: {
  offers: BundleItem[];
  onRefresh: () => Promise<void> | void;
}) {
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [archivedView, setArchivedView] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BundleItem | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [products, setProducts] = useState<
    Array<{ id: string; nameAr: string; price?: number | null }>
  >([]);
  const [query, setQuery] = useState("");
  const [mainQuery, setMainQuery] = useState("");

  const visible = useMemo(
    () => offers.filter((offer) => offer.archived === archivedView),
    [offers, archivedView],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products.filter((product) => product.nameAr.includes(query.trim()) || product.id.toLowerCase().includes(q)).slice(0, 8);
  }, [products, query]);

  const mainMatches = useMemo(() => {
    const q = mainQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products.filter((product) => product.nameAr.includes(mainQuery.trim()) || product.id.toLowerCase().includes(q)).slice(0, 8);
  }, [products, mainQuery]);

  const calc = useMemo(() => {
    const selectedPrice = form.productIds.reduce((sum, id) => {
      const price = products.find((product) => product.id === id)?.price || 0;
      return sum + price;
    }, 0);
    const discount = Math.min(100, Math.max(0, Number(form.discountPercent) || 0));
    return {
      original: Math.round(selectedPrice * 100) / 100,
      price: Math.round(selectedPrice * (1 - discount / 100) * 100) / 100,
      saving: Math.round((selectedPrice * discount / 100) * 100) / 100,
    };
  }, [form.productIds, form.discountPercent, products]);

  const ensureProducts = async () => {
    if (products.length) return;
    try {
      const response = await fetchWithAuth("/api/products?all=true");
      const data = await response.json();
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    }
  };

  const openDialog = async (offer: BundleItem | null) => {
    setEditing(offer);
    setForm(
      offer
        ? {
            titleAr: offer.titleAr,
            descriptionAr: offer.descriptionAr || "",
            image: offer.image || "",
            price: offer.price ? String(offer.price) : "",
            originalPrice: offer.originalPrice ? String(offer.originalPrice) : "",
            durationType: offer.durationType || "DAILY",
            durationValue: String(offer.durationValue ?? 7),
            discountPercent: String(offer.discountPercent ?? 0),
            mainProductId:
              offer.items.find((item) => item.isPrimary)?.productId ||
              offer.items[0]?.productId ||
              "",
            productIds: offer.items.map((item) => item.productId),
          }
        : EMPTY,
    );
    setQuery("");
    setMainQuery("");
    setDialogOpen(true);
    void ensureProducts();
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadImage(file, "/Store_UI/bundles");
      if (result.success && result.url) setForm((current) => ({ ...current, image: result.url! }));
      else toast.error("تعذّر الرفع", result.error || "حاول مرة أخرى");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleProduct = (id: string) => {
    setForm((current) => {
      const productIds = current.productIds.includes(id)
        ? current.productIds.filter((item) => item !== id)
        : [...current.productIds, id];
      return {
        ...current,
        productIds,
        mainProductId: productIds.includes(current.mainProductId)
          ? current.mainProductId
          : productIds[0] || "",
      };
    });
  };

  const setMainProduct = (id: string) => {
    setForm((current) => ({
      ...current,
      mainProductId: id,
      productIds: current.productIds.includes(id)
        ? current.productIds
        : [...current.productIds, id],
    }));
  };

  const handleSave = async () => {
    if (!form.titleAr.trim() || form.productIds.length === 0) {
      toast.error("بيانات ناقصة", "أدخل عنوان العرض واختر منتجاً واحداً على الأقل");
      return;
    }
    if (!form.mainProductId || !form.productIds.includes(form.mainProductId)) {
      toast.error("بيانات ناقصة", "اختر المنتج الأساسي من ضمن المنتجات المختارة");
      return;
    }
    const discount = Math.min(100, Math.max(0, Number(form.discountPercent) || 0));
    const selectedPrice = form.productIds.reduce((sum, id) => {
      const price = products.find((product) => product.id === id)?.price || 0;
      return sum + price;
    }, 0);
    const computedOriginal = Math.round(selectedPrice * 100) / 100;
    const computedPrice = Math.round(selectedPrice * (1 - discount / 100) * 100) / 100;
    setSaving(true);
    try {
      const payload = {
        titleAr: form.titleAr.trim(),
        descriptionAr: form.descriptionAr.trim() || null,
        image: form.image || null,
        price: form.price ? Number(form.price) : computedPrice,
        originalPrice: form.originalPrice ? Number(form.originalPrice) : computedOriginal,
        durationType: form.durationType,
        durationValue: form.durationType === "ONCE" ? null : Number(form.durationValue) || 1,
        discountPercent: discount,
        mainProductId: form.mainProductId,
        productIds: form.productIds,
      };
      const response = await fetchWithAuth(
        editing ? `/api/bundles/${editing.id}` : "/api/bundles",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ غير متوقع");
        return;
      }
      toast.success("تم", editing ? "تم تحديث العرض" : "تم إنشاء العرض الجماعي");
      setDialogOpen(false);
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setSaving(false);
    }
  };

  const setFlag = async (offer: BundleItem, field: "archived" | "isActive") => {
    setBusyId(offer.id);
    try {
      const response = await fetchWithAuth(`/api/bundles/${offer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !offer[field] }),
      });
      if (!response.ok) return toast.error("تعذّر التحديث");
      toast.success("تم", field === "archived" ? (offer.archived ? "تمت الاستعادة" : "نُقل للمحفوظات") : "تم تحديث الحالة");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (offer: BundleItem) => {
    const confirmed = await confirm({
      title: `حذف عرض «${offer.titleAr}»`,
      description: "لا يمكن التراجع عن حذف العرض الجماعي.",
      confirmText: "حذف العرض",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusyId(offer.id);
    try {
      const response = await fetchWithAuth(`/api/bundles/${offer.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const retry = response.headers.get("Retry-After");
        return toast.error(
          "تعذّر الحذف",
          retry
            ? `${data.error || "تم تجاوز حد الطلبات"} — أعد المحاولة بعد ${retry} ثانية`
            : data.error || `الخادم أعاد ${response.status}`,
        );
      }
      toast.success("تم", "تم حذف العرض");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          العروض الجماعية
          <span className={styles.panelCount}>{offers.length}</span>
        </div>
        <div className={styles.heroMeta}>
          <button
            type="button"
            className={`${styles.slotButton} ${!archivedView ? styles.slotButtonActive : ""}`}
            onClick={() => setArchivedView(false)}
          >
            العروض النشطة
          </button>
          <button
            type="button"
            className={`${styles.slotButton} ${archivedView ? styles.slotButtonActive : ""}`}
            onClick={() => setArchivedView(true)}
          >
            المحفوظات
          </button>
          <Button className={styles.primaryBtn} onClick={() => void openDialog(null)}>
            عرض جديد
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className={styles.empty}>{archivedView ? "المحفوظات فارغة." : "لا توجد عروض جماعية بعد."}</div>
      ) : (
        <div className={styles.grid}>
          {visible.map((offer) => (
            <article key={offer.id} className={styles.card}>
              <div className={styles.cardMedia}>
                {offer.image ? (
                  <OptimizedImage src={offer.image} alt={offer.titleAr} fill sizes="(max-width: 640px) 100vw, 33vw" />
                ) : (
                  <div className={styles.empty}>لا توجد صورة</div>
                )}
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{offer.titleAr}</h3>
                <p className={styles.cardMeta}>
                  الأساسي: {offer.items.find((item) => item.isPrimary)?.product.nameAr || offer.items[0]?.product.nameAr || "—"}
                  {" · "}
                  {offer.items.length} منتجات
                  {" · "}
                  خصم {offer.discountPercent ?? 0}%
                  {" · "}
                  {offer.price ? `${offer.price} ر.ي` : "سعر عند الطلب"}
                </p>
                <div className={styles.actions}>
                  <button type="button" className={styles.iconBtn} onClick={() => void setFlag(offer, archivedView ? "archived" : "isActive")} disabled={busyId === offer.id} aria-label="تغيير الحالة">
                    {archivedView ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </button>
                  <button type="button" className={styles.iconBtn} onClick={() => void openDialog(offer)} aria-label="تعديل العرض">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={() => void remove(offer)} aria-label="حذف العرض">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && setDialogOpen(false)}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.panelTitle}>{editing ? "تعديل العرض الجماعي" : "عرض جماعي جديد"}</DialogTitle>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>عنوان العرض *</Label>
              <Input className={styles.input} value={form.titleAr} onChange={(event) => setForm({ ...form, titleAr: event.target.value })} />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>تفاصيل العرض</Label>
              <textarea className={styles.textarea} value={form.descriptionAr} onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })} />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>سعر العرض</Label>
              <Input className={styles.input} type="number" min={0} value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>السعر قبل الخصم</Label>
              <Input className={styles.input} type="number" min={0} value={form.originalPrice} onChange={(event) => setForm({ ...form, originalPrice: event.target.value })} />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>نسبة خصم الباقة (٪)</Label>
              <Input
                className={styles.input}
                type="number"
                min={0}
                max={100}
                value={form.discountPercent}
                onChange={(event) => setForm({ ...form, discountPercent: event.target.value })}
              />
              <span className={styles.hint}>تُطبَّق تلقائياً على السعر عند حفظ العرض.</span>
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>صورة العرض</Label>
              <div className={styles.dropzone} role="button" tabIndex={0} onClick={() => fileRef.current?.click()} onKeyDown={(event) => event.key === "Enter" && fileRef.current?.click()}>
                {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
                <span>{form.image ? "تم اختيار الصورة" : "اضغط لرفع صورة العرض"}</span>
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void handleUpload(event)} />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>المنتج الأساسي *</Label>
              <Input className={styles.input} value={mainQuery} onChange={(event) => setMainQuery(event.target.value)} placeholder="ابحث عن المنتج الأساسي…" />
              <div className={styles.thumbGrid}>
                {mainMatches.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className={`${styles.slotButton} ${form.mainProductId === product.id ? styles.slotButtonActive : ""}`}
                    onClick={() => setMainProduct(product.id)}
                    aria-pressed={form.mainProductId === product.id}
                  >
                    {product.nameAr}
                  </button>
                ))}
              </div>
              <p className={styles.hint}>
                {form.mainProductId
                  ? `المنتج الأساسي: ${products.find((product) => product.id === form.mainProductId)?.nameAr || form.mainProductId}`
                  : "لم يُاختر منتج أساسي بعد — سيظهر وسم «المنتج الأساسي» على بطاقته."}
              </p>
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>المنتجات المضمنة في العرض</Label>
              <Input className={styles.input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن منتج…" />
              <div className={styles.thumbGrid}>
                {matches.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className={`${styles.slotButton} ${form.productIds.includes(product.id) ? styles.slotButtonActive : ""}`}
                    onClick={() => toggleProduct(product.id)}
                  >
                    {product.nameAr}
                  </button>
                ))}
              </div>
              <p className={styles.hint}>
                تم اختيار {form.productIds.length} منتج · المجموع قبل الخصم {calc.original.toLocaleString("ar-YE")} ر.ي
                {" · "}بعد خصم {Math.min(100, Math.max(0, Number(form.discountPercent) || 0))}%: {calc.price.toLocaleString("ar-YE")} ر.ي
                {" · "}توفير {calc.saving.toLocaleString("ar-YE")} ر.ي
              </p>
            </div>
          </div>
          <div className={styles.actions}>
            <Button className={styles.primaryBtn} onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
              حفظ العرض
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
