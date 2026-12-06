"use client";

import { useMemo, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  FileVideo,
  ImagePlus,
  Loader2,
  Pencil,
  Search,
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
import { uploadImage, uploadVideo } from "@/lib/upload";
import styles from "./ads-manager.module.css";

export interface PromoItem {
  id: string;
  titleAr: string;
  image: string;
  price?: number | null;
  link?: string | null;
  text?: string | null;
  videoUrl?: string | null;
  productId?: string | null;
  slot: number;
  durationType?: string | null;
  durationValue?: number | null;
  isActive: boolean;
}

type Form = {
  slot: string;
  titleAr: string;
  text: string;
  price: string;
  link: string;
  image: string;
  videoUrl: string;
  durationType: string;
  durationValue: string;
  productId: string;
  isActive: boolean;
};

const EMPTY: Form = {
  slot: "1",
  titleAr: "",
  text: "",
  price: "",
  link: "",
  image: "",
  videoUrl: "",
  durationType: "DAILY",
  durationValue: "7",
  productId: "",
  isActive: true,
};

const DURATIONS = [
  { value: "HOURS", label: "ساعات" },
  { value: "DAILY", label: "أيام" },
  { value: "WEEKLY", label: "أسابيع" },
  { value: "MONTHLY", label: "أشهر" },
  { value: "ONCE", label: "بدون انتهاء" },
];

export function PromosPanel({
  promos,
  onRefresh,
}: {
  promos: PromoItem[];
  onRefresh: () => Promise<void> | void;
}) {
  const confirm = useConfirm();
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [slotFilter, setSlotFilter] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PromoItem | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [products, setProducts] = useState<Array<{ id: string; nameAr: string }>>([]);
  const [productQuery, setProductQuery] = useState("");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promos.filter((ad) => {
      if (slotFilter && ad.slot !== slotFilter) return false;
      if (!q) return true;
      return (
        ad.titleAr.includes(search.trim()) ||
        (ad.text || "").includes(search.trim()) ||
        (ad.link || "").toLowerCase().includes(q)
      );
    });
  }, [promos, search, slotFilter]);

  const productMatches = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products.filter((product) => product.nameAr.includes(productQuery.trim()) || product.id.toLowerCase().includes(q)).slice(0, 6);
  }, [products, productQuery]);

  const loadProducts = async () => {
    if (products.length) return;
    try {
      const response = await fetchWithAuth("/api/products?all=true");
      const data = await response.json();
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    }
  };

  const openDialog = async (ad: PromoItem | null) => {
    setEditing(ad);
    setForm(
      ad
        ? {
            slot: String(ad.slot || 1),
            titleAr: ad.titleAr,
            text: ad.text || "",
            price: ad.price ? String(ad.price) : "",
            link: ad.link || "",
            image: ad.image || "",
            videoUrl: ad.videoUrl || "",
            durationType: ad.durationType || "DAILY",
            durationValue: String(ad.durationValue ?? 7),
            productId: ad.productId || "",
            isActive: ad.isActive,
          }
        : EMPTY,
    );
    setProductQuery("");
    setDialogOpen(true);
    void loadProducts();
  };

  const closeDialog = () => {
    if (!saving) setDialogOpen(false);
  };

  const handleFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
    kind: "image" | "video",
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const folder = `/Store_UI/ads/slot-${form.slot || 1}`;
      const result = kind === "image"
        ? await uploadImage(file, folder)
        : await uploadVideo(file, folder);
      if (!result.success || !result.url) {
        toast.error("تعذّر الرفع", result.error || "حاول مرة أخرى");
        return;
      }
      setForm((current) => ({
        ...current,
        ...(kind === "image" ? { image: result.url!, videoUrl: "" } : { videoUrl: result.url!, image: "" }),
      }));
    } finally {
      setUploading(false);
      if (kind === "image" && imageRef.current) imageRef.current.value = "";
      if (kind === "video" && videoRef.current) videoRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (!form.titleAr.trim() || (!form.image && !form.videoUrl)) {
      toast.error("بيانات ناقصة", "أدخل العنوان وأرفق صورة أو فيديو");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        slot: Number(form.slot) || 1,
        titleAr: form.titleAr.trim(),
        text: form.text.trim() || null,
        price: form.price ? Number(form.price) : null,
        link: form.link.trim() || null,
        image: form.image || "",
        videoUrl: form.videoUrl || null,
        durationType: form.durationType,
        durationValue: form.durationType === "ONCE" ? null : Number(form.durationValue) || 1,
        productId: form.productId || null,
        isActive: form.isActive,
      };
      const response = await fetchWithAuth(
        editing ? `/api/advertisements/${editing.id}` : "/api/advertisements",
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
      toast.success("تم", editing ? "تم تحديث الإعلان" : "تمت إضافة الإعلان");
      closeDialog();
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (ad: PromoItem) => {
    setBusyId(ad.id);
    try {
      const response = await fetchWithAuth(`/api/advertisements/${ad.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !ad.isActive }),
      });
      if (!response.ok) {
        toast.error("تعذّر التحديث");
        return;
      }
      toast.success("تم", ad.isActive ? "تم إيقاف الإعلان" : "تم تفعيل الإعلان");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (ad: PromoItem) => {
    const confirmed = await confirm({
      title: `حذف إعلان «${ad.titleAr}»`,
      description: "سيختفي الإعلان من كل صفحات المتجر فوراً.",
      confirmText: "حذف الإعلان",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusyId(ad.id);
    try {
      const response = await fetchWithAuth(`/api/advertisements?id=${ad.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const retry = response.headers.get("Retry-After");
        toast.error(
          "تعذّر الحذف",
          retry
            ? `${data.error || "تم تجاوز حد الطلبات"} — أعد المحاولة بعد ${retry} ثانية`
            : data.error || `الخادم أعاد ${response.status}`,
        );
        return;
      }
      toast.success("تم", "تم حذف الإعلان");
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
          الإعلانات الترويجية
          <span className={styles.panelCount}>{promos.length}</span>
        </div>
        <div className={styles.heroMeta}>
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon} aria-hidden="true"><Search width={14} height={14} /></span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث عن إعلان…"
              aria-label="البحث في الإعلانات"
              className={styles.searchInput}
            />
          </div>
          <Button className={styles.primaryBtn} onClick={() => void openDialog(null)}>
            <ImagePlus className="ml-2 h-4 w-4" />
            إعلان جديد
          </Button>
        </div>
      </div>

      <div className={styles.slotGrid} role="group" aria-label="تصفية حسب الخانة">
        {[1, 2, 3, 4, 5].map((slot) => (
          <button
            key={slot}
            type="button"
            className={`${styles.slotButton} ${slotFilter === slot ? styles.slotButtonActive : ""}`}
            onClick={() => setSlotFilter(slotFilter === slot ? null : slot)}
          >
            الخانة {slot} · {promos.filter((ad) => ad.slot === slot).length}
          </button>
        ))}
      </div>

      <p className={styles.hint} style={{ marginTop: "0.6rem" }}>
        الإعلان يُعرض كبانر عريض بكامل عرض الصفحة. المقاس المفضل 1600×600 بكسل (أو 1920×720)، والفيديو MP4/WEBM حتى 50 ميجابايت. أضف نصاً واحداً فقط يظهر مع العرض.
      </p>

      {visible.length === 0 ? (
        <div className={styles.empty}>لا توجد إعلانات مطابقة.</div>
      ) : (
        <div className={styles.grid} style={{ marginTop: "0.9rem" }}>
          {visible.map((ad) => (
            <article key={ad.id} className={styles.card}>
              <div className={styles.cardMedia}>
                {ad.videoUrl ? (
                  <video src={ad.videoUrl} poster={ad.image || undefined} muted playsInline className="h-full w-full object-cover" />
                ) : (
                  <OptimizedImage src={ad.image} alt={ad.titleAr} fill sizes="(max-width: 640px) 100vw, 33vw" />
                )}
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{ad.text || ad.titleAr}</h3>
                <p className={styles.cardMeta}>
                  الخانة {ad.slot} · {ad.durationType || "دائمة"} {ad.durationValue ? `(${ad.durationValue})` : ""}
                </p>
                <div className={styles.badges}>
                  <span className={`${styles.badge} ${ad.isActive ? styles.badgeOn : ""}`}>
                    {ad.isActive ? "نشط" : "موقف"}
                  </span>
                  {ad.productId && <span className={styles.badge}>مرتبط بمنتج</span>}
                </div>
                <div className={styles.actions}>
                  <button type="button" className={styles.iconBtn} onClick={() => void toggleActive(ad)} disabled={busyId === ad.id} aria-label="تفعيل أو إيقاف">
                    {ad.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button type="button" className={styles.iconBtn} onClick={() => void openDialog(ad)} aria-label="تعديل الإعلان">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={() => void remove(ad)} disabled={busyId === ad.id} aria-label="حذف الإعلان">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className={styles.dialog}>
          <DialogHeader>
            <DialogTitle className={styles.panelTitle}>
              {editing ? "تعديل الإعلان" : "إضافة إعلان ترويجي"}
            </DialogTitle>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <Label className={styles.label}>مكان العرض في الصفحة الرئيسية</Label>
              <div className={styles.slotGrid}>
                {[1, 2, 3, 4, 5].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`${styles.slotButton} ${Number(form.slot) === slot ? styles.slotButtonActive : ""}`}
                    onClick={() => setForm({ ...form, slot: String(slot) })}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>نوع المدة</Label>
              <select
                className={styles.select}
                value={form.durationType}
                onChange={(event) => setForm({ ...form, durationType: event.target.value })}
              >
                {DURATIONS.map((duration) => (
                  <option key={duration.value} value={duration.value}>{duration.label}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>العنوان / اسم العرض *</Label>
              <Input className={styles.input} value={form.titleAr} onChange={(event) => setForm({ ...form, titleAr: event.target.value })} />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>النص المعروض مع العرض</Label>
              <Input className={styles.input} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} />
            </div>
            {form.durationType !== "ONCE" && (
              <div className={styles.field}>
                <Label className={styles.label}>المدة</Label>
                <Input className={styles.input} type="number" min={1} value={form.durationValue} onChange={(event) => setForm({ ...form, durationValue: event.target.value })} />
              </div>
            )}
            <div className={styles.field}>
              <Label className={styles.label}>السعر المعروض (اختياري)</Label>
              <Input className={styles.input} type="number" min={0} value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>صورة العرض — JPG/PNG/WEBP، 1200×628</Label>
              <div className={styles.dropzone} role="button" tabIndex={0} onClick={() => imageRef.current?.click()} onKeyDown={(event) => event.key === "Enter" && imageRef.current?.click()}>
                {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
                <span>{form.image ? "تم اختيار الصورة — اضغط لتغييرها" : "اضغط لرفع صورة العرض"}</span>
              </div>
              <input ref={imageRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void handleFile(event, "image")} />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>أو فيديو العرض — MP4/WEBM</Label>
              <div className={styles.dropzone} role="button" tabIndex={0} onClick={() => videoRef.current?.click()} onKeyDown={(event) => event.key === "Enter" && videoRef.current?.click()}>
                {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileVideo className="h-6 w-6" />}
                <span>{form.videoUrl ? "تم اختيار الفيديو — اضغط لتغييره" : "اضغط لرفع فيديو العرض"}</span>
              </div>
              <input ref={videoRef} type="file" accept="video/mp4,video/webm" hidden onChange={(event) => void handleFile(event, "video")} />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>ربط العرض بمنتج — اختياري</Label>
              <Input className={styles.input} value={productQuery} onChange={(event) => setProductQuery(event.target.value)} placeholder="ابحث عن منتج…" />
              {form.productId && <p className={styles.hint}>المنتج المختار: {form.productId}</p>}
              <div className={styles.thumbGrid}>
                {productMatches.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className={`${styles.slotButton} ${form.productId === product.id ? styles.slotButtonActive : ""}`}
                    onClick={() => setForm({ ...form, productId: product.id })}
                  >
                    {product.nameAr}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>رابط مخصص — اختياري</Label>
              <Input className={styles.input} dir="ltr" value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>حالة العرض</Label>
              <button
                type="button"
                className={`${styles.slotButton} ${form.isActive ? styles.slotButtonActive : ""}`}
                onClick={() => setForm({ ...form, isActive: !form.isActive })}
              >
                {form.isActive ? "مفعل" : "موقف"}
              </button>
            </div>
          </div>
          <div className={styles.actions}>
            <Button className={styles.primaryBtn} onClick={() => void handleSave()} disabled={saving || uploading}>
              {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
              {saving ? "جارٍ الحفظ…" : "حفظ الإعلان"}
            </Button>
            <Button className={styles.ghostBtn} onClick={closeDialog} disabled={saving}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
