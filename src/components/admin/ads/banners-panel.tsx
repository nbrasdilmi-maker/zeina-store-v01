"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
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
import { uploadImage } from "@/lib/upload";
import styles from "./ads-manager.module.css";

export interface BannerItem {
  id: string;
  name?: string;
  nameAr?: string;
  title: string;
  titleAr: string;
  subtitleAr?: string | null;
  descriptionAr?: string | null;
  image: string;
  link?: string | null;
  ctaAr?: string | null;
  order: number;
  maxImages: number;
  isActive: boolean;
  images?: Array<{ id: string; url: string; mark: number | null }>;
}

interface StudioImage {
  url: string;
  mark: number | null;
}

type Form = {
  titleAr: string;
  title: string;
  subtitleAr: string;
  descriptionAr: string;
  ctaAr: string;
  link: string;
  maxImages: string;
  isActive: boolean;
};

const EMPTY: Form = {
  titleAr: "",
  title: "",
  subtitleAr: "",
  descriptionAr: "",
  ctaAr: "",
  link: "",
  maxImages: "5",
  isActive: true,
};

export function BannersPanel({
  banners,
  onRefresh,
}: {
  banners: BannerItem[];
  onRefresh: () => Promise<void> | void;
}) {
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<BannerItem | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [studioImages, setStudioImages] = useState<StudioImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return banners;
    return banners.filter(
      (banner) =>
        banner.titleAr.includes(search.trim()) ||
        banner.title.toLowerCase().includes(q),
    );
  }, [banners, search]);

  const openDialog = async (banner: BannerItem | null) => {
    setEditing(banner);
    setForm(
      banner
        ? {
            titleAr: banner.titleAr,
            title: banner.title || "",
            subtitleAr: banner.subtitleAr || "",
            descriptionAr: banner.descriptionAr || "",
            ctaAr: banner.ctaAr || "",
            link: banner.link || "",
            maxImages: String(banner.maxImages || 1),
            isActive: banner.isActive,
          }
        : EMPTY,
    );
    setStudioImages([]);
    setDialogOpen(true);
    if (banner) {
      try {
        const response = await fetchWithAuth(
          `/api/banner-images?bannerId=${banner.id}`,
        );
        const data = await response.json();
        setStudioImages(
          (data.images || []).map((image: { url: string; mark: number | null }) => ({
            url: image.url,
            mark: image.mark,
          })),
        );
      } catch {
        setStudioImages([]);
      }
    }
  };

  const closeDialog = () => {
    if (!saving) {
      setDialogOpen(false);
      setEditing(null);
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      for (const file of files) {
        const result = await uploadImage(file, "/Store_UI/banners");
        if (!result.success || !result.url) {
          toast.error("تعذّر الرفع", result.error || "حاول مرة أخرى");
          continue;
        }
        setStudioImages((current) =>
          current.some((image) => image.url === result.url)
            ? current
            : [...current, { url: result.url!, mark: null }],
        );
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleMark = (url: string) => {
    setStudioImages((current) => {
      const existing = current.find((image) => image.url === url);
      const limit = Math.max(1, Number(form.maxImages) || 1);
      if (existing?.mark) {
        const removed = existing.mark;
        return current.map((image) =>
          image.url === url
            ? { ...image, mark: null }
            : image.mark && image.mark > removed
              ? { ...image, mark: image.mark - 1 }
              : image,
        );
      }
      const nextMark = current.filter((image) => image.mark).length + 1;
      if (nextMark > limit) {
        toast.error("الحد الأقصى", `يمكن تحديد ${limit} صورة فقط`);
        return current;
      }
      return current.map((image) =>
        image.url === url ? { ...image, mark: nextMark } : image,
      );
    });
  };

  const handleSave = async () => {
    if (!form.titleAr.trim()) {
      toast.error("بيانات ناقصة", "أدخل عنوان البنر بالعربية");
      return;
    }
    setSaving(true);
    try {
      const firstImage = studioImages.find((image) => image.mark === 1)?.url
        || studioImages[0]?.url
        || "";
      const payload = {
        titleAr: form.titleAr.trim(),
        title: form.title.trim() || form.titleAr.trim(),
        subtitleAr: form.subtitleAr.trim() || null,
        descriptionAr: form.descriptionAr.trim() || null,
        ctaAr: form.ctaAr.trim() || null,
        link: form.link.trim() || null,
        maxImages: Math.max(1, Number(form.maxImages) || 1),
        isActive: form.isActive,
        ...(firstImage ? { image: firstImage } : {}),
      };
      const response = await fetchWithAuth(
        editing ? `/api/banners/${editing.id}` : "/api/banners",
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

      const bannerId = editing?.id || data.banner?.id;
      if (bannerId && studioImages.length) {
        const saveResponse = await fetchWithAuth("/api/banner-images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bannerId, images: studioImages }),
        });
        const saveData = await saveResponse.json().catch(() => ({}));
        if (!saveResponse.ok || !saveData.success) {
          toast.error("تعذّر حفظ ترتيب الصور", saveData.error || "أعد المحاولة");
          return;
        }
      }

      toast.success("تم", editing ? "تم تحديث البنر" : "تمت إضافة البنر");
      closeDialog();
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (banner: BannerItem) => {
    setBusyId(banner.id);
    try {
      const response = await fetchWithAuth(`/api/banners/${banner.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !banner.isActive }),
      });
      if (!response.ok) {
        toast.error("تعذّر التحديث");
        return;
      }
      toast.success("تم", banner.isActive ? "تم إيقاف البنر" : "تم تفعيل البنر");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (banner: BannerItem) => {
    const confirmed = await confirm({
      title: `حذف بنر «${banner.titleAr}»`,
      description: "سيختفي البنر من المتجر فوراً. ملفات الصور تبقى في التخزين.",
      confirmText: "حذف البنر",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusyId(banner.id);
    try {
      const response = await fetchWithAuth(`/api/banners?id=${banner.id}`, {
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
      toast.success("تم", "تم حذف البنر");
      void onRefresh();
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    } finally {
      setBusyId(null);
    }
  };

  const markedCount = studioImages.filter((image) => image.mark).length;

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          البنرات الرئيسية
          <span className={styles.panelCount}>{banners.length}</span>
        </div>
        <div className={styles.heroMeta}>
          <div className={styles.searchWrap}>
            <span className={styles.searchIcon} aria-hidden="true">
              <Search width={14} height={14} />
            </span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث عن بنر…"
              aria-label="البحث في البنرات"
              className={styles.searchInput}
            />
          </div>
          <Button className={styles.primaryBtn} onClick={() => void openDialog(null)}>
            <ImagePlus className="ml-2 h-4 w-4" />
            بنر جديد
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className={styles.empty}>لا توجد بنرات مطابقة.</div>
      ) : (
        <div className={styles.grid}>
          {visible.map((banner) => (
            <article key={banner.id} className={styles.card}>
              <div className={styles.cardMedia}>
                <OptimizedImage
                  src={banner.image}
                  alt={banner.titleAr}
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                />
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{banner.titleAr}</h3>
                <p className={styles.cardMeta}>
                  {banner.images?.length || 0} صورة في الاستوديو · حتى {banner.maxImages} للعرض
                </p>
                <div className={styles.badges}>
                  <span className={`${styles.badge} ${banner.isActive ? styles.badgeOn : ""}`}>
                    {banner.isActive ? "نشط" : "موقف"}
                  </span>
                </div>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => void toggleActive(banner)}
                    disabled={busyId === banner.id}
                    aria-label={banner.isActive ? "إيقاف البنر" : "تفعيل البنر"}
                  >
                    {banner.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => void openDialog(banner)}
                    aria-label="تعديل البنر"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                    onClick={() => void remove(banner)}
                    disabled={busyId === banner.id}
                    aria-label="حذف البنر"
                  >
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
              {editing ? "تعديل البنر" : "إضافة بنر جديد"}
            </DialogTitle>
          </DialogHeader>
          <div className={styles.formGrid}>
            <div className={styles.field}>
              <Label className={styles.label}>العنوان بالعربية *</Label>
              <Input
                className={styles.input}
                value={form.titleAr}
                onChange={(event) => setForm({ ...form, titleAr: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>العنوان بالإنجليزية</Label>
              <Input
                className={styles.input}
                dir="ltr"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>العنوان الفرعي</Label>
              <Input
                className={styles.input}
                value={form.subtitleAr}
                onChange={(event) => setForm({ ...form, subtitleAr: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>نص الزر</Label>
              <Input
                className={styles.input}
                value={form.ctaAr}
                onChange={(event) => setForm({ ...form, ctaAr: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>عدد الصور المعروضة</Label>
              <Input
                className={styles.input}
                type="number"
                min={1}
                max={20}
                value={form.maxImages}
                onChange={(event) => setForm({ ...form, maxImages: event.target.value })}
              />
            </div>
            <div className={styles.field}>
              <Label className={styles.label}>رابط التوجه</Label>
              <Input
                className={styles.input}
                dir="ltr"
                value={form.link}
                onChange={(event) => setForm({ ...form, link: event.target.value })}
              />
            </div>
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>الوصف</Label>
              <textarea
                className={styles.textarea}
                value={form.descriptionAr}
                onChange={(event) => setForm({ ...form, descriptionAr: event.target.value })}
              />
            </div>

            <div className={`${styles.field} ${styles.fieldWide}`}>
              <Label className={styles.label}>استوديو صور البنر</Label>
              <div
                className={styles.dropzone}
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(event) => event.key === "Enter" && fileRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <ImagePlus className="h-6 w-6" />
                )}
                <span>ارفع صورة أو عدة صور إلى استوديو البنر</span>
                <span className={styles.hint}>
                  المقاس المفضل 1920×640 بكسل · حتى 5 ميجابايت للصورة · JPG/PNG/WEBP
                </span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={(event) => void handleUpload(event)}
              />
              {studioImages.length > 0 && (
                <>
                  <p className={styles.hint}>
                    اضغط على الصورة لتضع عليها علامة الترتيب. المُعلَّمة ({markedCount}) من أصل {studioImages.length}. رقم 1 يظهر أولاً.
                  </p>
                  <div className={styles.thumbGrid}>
                    {studioImages.map((image) => (
                      <button
                        type="button"
                        key={image.url}
                        className={`${styles.thumb} ${image.mark ? styles.thumbMarked : ""}`}
                        onClick={() => toggleMark(image.url)}
                        aria-label={image.mark ? `إزالة العلامة ${image.mark}` : "تعليم الصورة"}
                      >
                        <OptimizedImage
                          src={image.url}
                          alt=""
                          fill
                          sizes="160px"
                        />
                        {image.mark && <span className={styles.markBadge}>{image.mark}</span>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className={styles.actions}>
            <Button className={styles.primaryBtn} onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
              {saving ? "جارٍ الحفظ…" : "حفظ البنر وترتيب الصور"}
            </Button>
            <Button className={styles.ghostBtn} onClick={closeDialog} disabled={saving}>
              إلغاء
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
