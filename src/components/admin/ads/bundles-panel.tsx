"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ImagePlus,
  Loader2,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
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

interface SuggestionProductLight {
  id: string;
  nameAr: string;
  price: number;
  mainImage: string;
  stock: number;
  soldQty: number;
}

interface BundleSuggestionItem {
  key: string;
  anchor: SuggestionProductLight & {
    costPrice: number | null;
    daysStagnant: number;
    neverSold: boolean;
    stockValue: number | null;
  };
  companions: SuggestionProductLight[];
  productIds: string[];
  mainProductId: string;
  totalOriginalPrice: number;
  suggestedTitleAr: string;
  suggestedDiscountPercent: number;
  reasons: string[];
}

const REJECTED_KEY = "zeina_rejected_bundle_suggestions_v1";
const REJECTED_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function loadRejected(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(REJECTED_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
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
  const [subView, setSubView] = useState<"offers" | "suggestions">("offers");
  const [suggestions, setSuggestions] = useState<BundleSuggestionItem[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [continueQueue, setContinueQueue] = useState<BundleSuggestionItem[]>([]);
  const [rejected, setRejected] = useState<Record<string, number>>(loadRejected);

  const visibleSuggestions = useMemo(
    () =>
      suggestions.filter((s) => {
        const at = rejected[s.key];
        return !(at && Date.now() - at < REJECTED_TTL_MS);
      }),
    [suggestions, rejected],
  );

  const loadSuggestions = useCallback(async () => {
    setSuggestionsLoading(true);
    setSuggestionsError(null);
    try {
      const response = await fetchWithAuth(
        "/api/admin/bundles/suggestions?days=90&size=4&limit=12",
        { cache: "no-store" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر جلب الاقتراحات");
      const list: BundleSuggestionItem[] = data.suggestions || [];
      setSuggestions(list);
      setSelectedKeys((prev) => prev.filter((k) => list.some((s) => s.key === k)));
    } catch (error) {
      setSuggestionsError(
        error instanceof Error ? error.message : "تعذّر جلب اقتراحات الأتمتة",
      );
    } finally {
      setSuggestionsLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (subView === "suggestions")
      void Promise.resolve().then(() => void loadSuggestions());
  }, [subView, loadSuggestions]);

  const toggleSuggestion = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const rejectSuggestion = (suggestion: BundleSuggestionItem) => {
    const next = { ...rejected, [suggestion.key]: Date.now() };
    setRejected(next);
    try {
      window.localStorage.setItem(REJECTED_KEY, JSON.stringify(next));
    } catch {
      /* التخزين ممتلئ — الرفض يبقى لهذه الجلسة فقط */
    }
    setSuggestions((prev) => prev.filter((s) => s.key !== suggestion.key));
    setSelectedKeys((prev) => prev.filter((k) => k !== suggestion.key));
    setContinueQueue((prev) => prev.filter((s) => s.key !== suggestion.key));
  };

  const openForSuggestion = async (suggestion: BundleSuggestionItem) => {
    setEditing(null);
    setForm({
      ...EMPTY,
      titleAr: suggestion.suggestedTitleAr,
      mainProductId: suggestion.mainProductId,
      productIds: suggestion.productIds,
      discountPercent: String(suggestion.suggestedDiscountPercent),
    });
    setQuery("");
    setMainQuery("");
    setDialogOpen(true);
    void ensureProducts();
  };

  const openNextInQueue = (queue: BundleSuggestionItem[]) => {
    const [next, ...rest] = queue;
    if (!next) return;
    setContinueQueue(rest);
    setSelectedKeys((prev) => prev.filter((k) => k !== next.key));
    void openForSuggestion(next);
  };

  const handleContinue = () => {
    const selected = visibleSuggestions.filter((s) => selectedKeys.includes(s.key));
    if (!selected.length) return;
    const [first, ...rest] = selected;
    setContinueQueue(rest);
    setSelectedKeys((prev) => prev.filter((k) => k !== first.key));
    void openForSuggestion(first);
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (open) {
      setDialogOpen(true);
      return;
    }
    // إغلاق دون حفظ = تخطٍّ للاقتراح الحالي والمتابعة للتالي في القائمة.
    if (continueQueue.length > 0) {
      openNextInQueue(continueQueue);
      return;
    }
    setDialogOpen(false);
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
      void onRefresh();
      // أكمل بقية اقتراحات الأتمتة المختارة تباعاً في نفس النافذة.
      if (continueQueue.length > 0) {
        openNextInQueue(continueQueue);
        return;
      }
      setDialogOpen(false);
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
            className={`${styles.slotButton} ${subView === "offers" ? styles.slotButtonActive : ""}`}
            onClick={() => setSubView("offers")}
            aria-pressed={subView === "offers"}
          >
            العروض الحالية
          </button>
          <button
            type="button"
            className={`${styles.slotButton} ${subView === "suggestions" ? styles.slotButtonActive : ""}`}
            onClick={() => setSubView("suggestions")}
            aria-pressed={subView === "suggestions"}
          >
            <Sparkles className="ml-1 h-4 w-4" />
            اقتراحات الأتمتة
          </button>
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
          {subView === "offers" && (
            <Button className={styles.primaryBtn} onClick={() => void openDialog(null)}>
              عرض جديد
            </Button>
          )}
        </div>
      </div>

      {subView === "suggestions" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--z-text-muted)]">
              منتجات راكدة بلا بيع منذ ٩٠ يوماً — مقترنة برفقاء الأعلى مبيعاً في فئتها.
            </p>
            <button
              type="button"
              className={styles.slotButton}
              onClick={() => void loadSuggestions()}
              disabled={suggestionsLoading}
              aria-label="إعادة توليد الاقتراحات"
            >
              <RefreshCw className={`ml-1 h-4 w-4 ${suggestionsLoading ? "animate-spin" : ""}`} />
              إعادة التوليد
            </button>
          </div>

          {suggestionsLoading && visibleSuggestions.length === 0 ? (
            <div className={styles.empty}>جارٍ توليد الاقتراحات…</div>
          ) : suggestionsError ? (
            <div className={styles.empty}>
              {suggestionsError}{" "}
              <button type="button" className={styles.slotButton} onClick={() => void loadSuggestions()}>
                حاول مجدداً
              </button>
            </div>
          ) : visibleSuggestions.length === 0 ? (
            <div className={styles.empty}>لا توجد منتجات راكدة حالياً — كل منتجاتك تتحرك.</div>
          ) : (
            <>
              <div className={styles.grid}>
                {visibleSuggestions.map((suggestion) => (
                  <article key={suggestion.key} className={styles.card}>
                    <div className={styles.cardMedia}>
                      {suggestion.anchor.mainImage ? (
                        <OptimizedImage src={suggestion.anchor.mainImage} alt={suggestion.anchor.nameAr} fill sizes="(max-width: 640px) 100vw, 33vw" />
                      ) : (
                        <div className={styles.empty}>لا توجد صورة</div>
                      )}
                    </div>
                    <div className={styles.cardBody}>
                      <h3 className={styles.cardTitle}>{suggestion.anchor.nameAr}</h3>
                      <p className={styles.cardMeta}>
                        <span className="tabular-nums">
                          {suggestion.anchor.neverSold
                            ? "بلا أي بيع من قبل"
                            : `بلا بيع منذ ${suggestion.anchor.daysStagnant} يوم`}
                        </span>
                        {" · "}المخزون <span className="tabular-nums">{suggestion.anchor.stock}</span>
                        {suggestion.anchor.stockValue != null && (
                          <>
                            {" · "}قيمة المخزون{" "}
                            <span className="tabular-nums">
                              {suggestion.anchor.stockValue.toLocaleString("ar-YE")}
                            </span>{" "}
                            ر.ي
                          </>
                        )}
                      </p>
                      <p className={styles.cardMeta}>
                        الروتين الكامل: {suggestion.companions.map((c) => c.nameAr).join(" + ")}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={selectedKeys.includes(suggestion.key)}
                            onChange={() => toggleSuggestion(suggestion.key)}
                            className="h-5 w-5 accent-[#3D3021]"
                          />
                          اختيار للمتابعة
                        </label>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => rejectSuggestion(suggestion)}
                          aria-label="رفض الاقتراح"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm tabular-nums">
                  تم اختيار {selectedKeys.length} اقتراح
                </span>
                <Button
                  className={styles.primaryBtn}
                  onClick={handleContinue}
                  disabled={selectedKeys.length === 0 || suggestionsLoading}
                >
                  <Sparkles className="ml-2 h-4 w-4" />
                  متابعة ({selectedKeys.length})
                </Button>
              </div>
            </>
          )}
        </div>
      ) : visible.length === 0 ? (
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

      <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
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
