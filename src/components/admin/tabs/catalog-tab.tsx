"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BadgeCheck,
  Boxes,
  ChevronLeft,
  Edit3,
  FolderTree,
  ImageIcon,
  Lock,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptimizedImage } from "@/components/ui/optimized-image";

export interface CatalogCategory {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string | null;
  parentId?: string | null;
  productCount?: number;
  _count?: { products: number };
  children?: CatalogCategory[];
}

export interface CatalogBrand {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  logo?: string | null;
  productCount?: number;
  _count?: { products: number };
}

export interface CatalogProduct {
  id: string;
  name: string;
  nameAr: string;
  price: number;
  originalPrice?: number | null;
  mainImage: string;
  stock: number;
  isActive: boolean;
  isFeatured: boolean;
  categoryId?: string | null;
  category?: CatalogCategory | null;
  brandId?: string | null;
  brand?: CatalogBrand | null;
}

interface CatalogTabProps {
  categories: CatalogCategory[];
  brands: CatalogBrand[];
  products: CatalogProduct[];
  onRefresh: () => void;
  onNewCategory: () => void;
  onAddSubcategory: (parent: CatalogCategory) => void;
  onEditCategory: (category: CatalogCategory) => void;
  onDeleteCategory: (categoryId: string) => void;
  onNewProduct: (categoryId?: string) => void;
  onEditProduct: (product: CatalogProduct) => void;
  onDeleteProduct: (productId: string) => void;
  onToggleFeatured: (product: CatalogProduct) => void;
  onNewBrand: () => void;
  onEditBrand: (brand: CatalogBrand) => void;
  onDeleteBrand: (brandId: string) => void;
}

const CATEGORY_GRADIENTS = [
  "linear-gradient(135deg, #2f3b33 0%, #5c6b50 55%, #c9a962 160%)",
  "linear-gradient(135deg, #3a2f2a 0%, #7a5c44 55%, #d8b98a 160%)",
  "linear-gradient(135deg, #2c3345 0%, #55617d 55%, #a9b6cf 160%)",
  "linear-gradient(135deg, #3f2d35 0%, #7d5665 55%, #d7a9b8 160%)",
];

function flattenCategories(categories: CatalogCategory[]): CatalogCategory[] {
  const result: CatalogCategory[] = [];
  const visit = (items: CatalogCategory[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children?.length) visit(item.children);
    }
  };
  visit(categories);
  return result;
}

function getDescendantIds(
  categoryId: string,
  flat: CatalogCategory[],
): Set<string> {
  const ids = new Set<string>([categoryId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const category of flat) {
      if (category.parentId && ids.has(category.parentId) && !ids.has(category.id)) {
        ids.add(category.id);
        grew = true;
      }
    }
  }
  return ids;
}

function categoryInitial(category: CatalogCategory) {
  return (category.nameAr || category.name || "؟").trim().charAt(0);
}

function brandInitial(brand: CatalogBrand) {
  return (brand.nameAr || brand.name || "؟").trim().charAt(0);
}

export function CatalogTab({
  categories,
  brands,
  products,
  onRefresh,
  onNewCategory,
  onAddSubcategory,
  onEditCategory,
  onDeleteCategory,
  onNewProduct,
  onEditProduct,
  onDeleteProduct,
  onToggleFeatured,
  onNewBrand,
  onEditBrand,
  onDeleteBrand,
}: CatalogTabProps) {
  const reduceMotion = useReducedMotion();
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [search, setSearch] = useState("");

  const flat = useMemo(() => flattenCategories(categories), [categories]);
  const selectedCategory = flat.find(
    (category) => category.id === selectedCategoryId,
  );
  const activeParent = selectedCategory?.parentId
    ? flat.find((category) => category.id === selectedCategory?.parentId)
    : undefined;

  const scopeIds = useMemo(() => {
    if (selectedCategoryId === "all") return null;
    return getDescendantIds(selectedCategoryId, flat);
  }, [selectedCategoryId, flat]);

  const scopedProducts = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return products.filter((product) => {
      const inScope =
        !scopeIds || (product.categoryId ? scopeIds.has(product.categoryId) : false);
      if (!inScope) return false;
      if (!normalized) return true;
      return (
        product.nameAr.toLowerCase().includes(normalized) ||
        product.name.toLowerCase().includes(normalized) ||
        (product.brand?.nameAr || "").toLowerCase().includes(normalized) ||
        (product.brand?.name || "").toLowerCase().includes(normalized) ||
        (product.category?.nameAr || "").toLowerCase().includes(normalized)
      );
    });
  }, [products, scopeIds, search]);

  const totalProducts = useMemo(
    () => products.filter((product) => product.isActive).length,
    [products],
  );

  const scopeLabel = selectedCategory
    ? selectedCategory.nameAr
    : "كل المنتجات";

  const totalBrandProducts = useMemo(
    () => brands.reduce((total, brand) => total + (brand.productCount ?? 0), 0),
    [brands],
  );

  return (
    <div className="space-y-6">
      {/* ===== ترويسة الكتالوج ===== */}
      <section className="relative overflow-hidden rounded-[24px] border border-[var(--z-border-gold)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)] sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-40 blur-3xl"
          style={{ background: "var(--z-mesh-gold)" }}
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--z-border-gold)] bg-[var(--z-surface-muted)] px-3 py-1 text-[11px] font-semibold tracking-wide text-[var(--z-accent-strong)]">
              <Sparkles className="h-3.5 w-3.5" />
              مساحة عمل واحدة
            </span>
            <h1 className="text-2xl font-bold text-[var(--z-primary)] sm:text-3xl">
              الكتالوج
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--z-text-muted)]">
              أدر الأقسام والمنتجات والماركات من مكان واحد. اختر قسماً لعرض
              منتجاته فقط، وأضف أقساماً فرعية بلا حدود.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onRefresh}
              className="h-10 gap-2 border-[var(--z-border)]"
            >
              <RefreshCw className="h-4 w-4" />
              تحديث
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onNewBrand}
              className="h-10 gap-2 border-[var(--z-border-gold)] text-[var(--z-accent-strong)]"
            >
              <BadgeCheck className="h-4 w-4" />
              ماركة جديدة
            </Button>
            <Button
              type="button"
              onClick={onNewCategory}
              className="h-10 gap-2 bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
            >
              <FolderTree className="h-4 w-4" />
              قسم جديد
            </Button>
            <Button
              type="button"
              onClick={() => onNewProduct(selectedCategoryId === "all" ? undefined : selectedCategoryId)}
              className="h-10 gap-2 bg-[var(--z-accent-strong)] text-[var(--z-primary)] hover:brightness-105"
            >
              <PackagePlus className="h-4 w-4" />
              منتج جديد
            </Button>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-3 gap-2.5 sm:max-w-lg">
          {[
            { label: "الأقسام", value: flat.length, icon: FolderTree },
            { label: "المنتجات النشطة", value: totalProducts, icon: ShoppingBag },
            { label: "الماركات", value: brands.length, icon: BadgeCheck },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] px-3 py-2.5"
            >
              <item.icon className="mb-1 h-4 w-4 text-[var(--z-accent-strong)]" />
              <p className="text-lg font-bold leading-none text-[var(--z-primary)]">
                {new Intl.NumberFormat("ar-YE").format(item.value)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--z-text-muted)]">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== الماركات ===== */}
      <section aria-labelledby="catalog-brands-title" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="catalog-brands-title"
              className="flex items-center gap-2 text-base font-bold text-[var(--z-primary)]"
            >
              <BadgeCheck className="h-4 w-4 text-[var(--z-accent-strong)]" />
              الماركات
            </h2>
            <p className="mt-0.5 text-xs text-[var(--z-text-muted)]">
              {brands.length > 0
                ? `${brands.length} ماركة مرتبطة بـ ${totalBrandProducts} منتج`
                : "أضف الماركات لتظهر كفلتر مستقل في المتجر"}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={onNewBrand}
            className="h-9 shrink-0 gap-1.5 border-[var(--z-border-gold)] text-xs text-[var(--z-accent-strong)]"
          >
            <Plus className="h-3.5 w-3.5" />
            إضافة
          </Button>
        </div>

        {brands.length === 0 ? (
          <button
            type="button"
            onClick={onNewBrand}
            className="group flex w-full items-center justify-between gap-4 rounded-[20px] border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface)] p-4 text-right transition hover:border-[var(--z-accent-strong)] hover:bg-[var(--z-surface-muted)]"
          >
            <span className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--z-surface-muted)] text-[var(--z-accent-strong)]">
                <BadgeCheck className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-[var(--z-primary)]">
                  لا توجد ماركات بعد
                </span>
                <span className="mt-0.5 block text-xs text-[var(--z-text-muted)]">
                  الماركة اختيارية لكل منتج، وتظهر كفلتر داخل القسم الحالي.
                </span>
              </span>
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--z-border)] text-[var(--z-accent-strong)] transition group-hover:bg-[var(--z-accent-soft)]">
              <Plus className="h-4 w-4" />
            </span>
          </button>
        ) : (
          <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {brands.map((brand) => (
              <article
                key={brand.id}
                className="group relative w-[220px] shrink-0 snap-start overflow-hidden rounded-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-[var(--z-shadow)]"
              >
                <div className="flex items-start gap-3">
                  <div className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] text-base font-bold text-[var(--z-accent-strong)]">
                    {brand.logo ? (
                      <OptimizedImage
                        src={brand.logo}
                        alt={brand.nameAr}
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      brandInitial(brand)
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-[var(--z-primary)]">
                      {brand.nameAr}
                    </h3>
                    <p className="truncate text-[11px] text-[var(--z-text-subtle)]" dir="ltr">
                      {brand.name}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <Badge
                    variant="outline"
                    className="border-[var(--z-border)] text-[10px] font-medium text-[var(--z-text-muted)]"
                  >
                    {brand.productCount ?? 0} منتج
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`تعديل ماركة ${brand.nameAr}`}
                      onClick={() => onEditBrand(brand)}
                      className="h-8 w-8 p-0 text-[var(--z-text-muted)] hover:text-[var(--z-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`حذف ماركة ${brand.nameAr}`}
                      onClick={() => onDeleteBrand(brand.id)}
                      disabled={(brand.productCount ?? 0) > 0}
                      title={
                        (brand.productCount ?? 0) > 0
                          ? "لا يمكن حذف ماركة مرتبطة بمنتجات"
                          : "حذف الماركة"
                      }
                      className="h-8 w-8 p-0 text-[var(--z-text-muted)] hover:text-[var(--z-rose)] disabled:opacity-40"
                    >
                      {(brand.productCount ?? 0) > 0 ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              </article>
            ))}
            <button
              type="button"
              onClick={onNewBrand}
              className="flex w-[150px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface)] text-[var(--z-text-muted)] transition hover:border-[var(--z-accent-strong)] hover:text-[var(--z-accent-strong)]"
            >
              <span className="grid h-9 w-9 place-items-center rounded-full border border-current">
                <Plus className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold">ماركة جديدة</span>
            </button>
          </div>
        )}
      </section>

      {/* ===== الأقسام ===== */}
      <section aria-labelledby="catalog-categories-title" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2
              id="catalog-categories-title"
              className="flex items-center gap-2 text-base font-bold text-[var(--z-primary)]"
            >
              <FolderTree className="h-4 w-4 text-[var(--z-accent-strong)]" />
              الأقسام
            </h2>
            <p className="mt-0.5 text-xs text-[var(--z-text-muted)]">
              الأقسام الرئيسية والفرعية — اختر قسماً لتصفية منتجاته
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={onNewCategory}
            className="h-9 shrink-0 gap-1.5 border-[var(--z-border-gold)] text-xs text-[var(--z-accent-strong)]"
          >
            <Plus className="h-3.5 w-3.5" />
            قسم
          </Button>
        </div>

        {categories.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface)] px-5 py-12 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--z-surface-muted)] text-[var(--z-accent-strong)]">
              <FolderTree className="h-8 w-8" />
            </span>
            <h3 className="mt-4 text-base font-bold text-[var(--z-primary)]">
              ابدأ بإنشاء أول قسم
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[var(--z-text-muted)]">
              لا توجد أقسام بعد. أنشئ أقساماً رئيسية مثل العطور والمكياج
              والعناية، ثم أضف أقساماً فرعية بلا حدود.
            </p>
            <Button
              type="button"
              onClick={onNewCategory}
              className="mt-5 h-10 gap-2 bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
            >
              <Plus className="h-4 w-4" />
              إنشاء أول قسم
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {categories.map((category, index) => {
              const children = category.children || [];
              const directProducts = category._count?.products ?? 0;
              const total = category.productCount ?? directProducts;
              const isBlocked = children.length > 0 || total > 0;
              const isSelected = selectedCategoryId === category.id;

              return (
                <motion.article
                  key={category.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.03 }}
                  className={`group relative overflow-hidden rounded-[22px] border bg-[var(--z-surface)] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-[var(--z-shadow-lg)] ${
                    isSelected
                      ? "border-[var(--z-accent-strong)] ring-2 ring-[var(--z-accent-soft)]"
                      : "border-[var(--z-border)]"
                  }`}
                >
                  <div className="relative h-32 overflow-hidden">
                    {category.image ? (
                      <OptimizedImage
                        src={category.image}
                        alt={category.nameAr}
                        fill
                        sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 33vw"
                        className="object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            CATEGORY_GRADIENTS[index % CATEGORY_GRADIENTS.length],
                        }}
                      >
                        <span className="absolute -bottom-4 left-3 text-[86px] font-black leading-none text-white/15">
                          {categoryInitial(category)}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />
                    <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                      <Badge className="border-white/20 bg-black/30 text-[10px] font-medium text-white backdrop-blur">
                        <Package className="ml-1 h-3 w-3" />
                        {total} منتج
                      </Badge>
                      <div className="flex items-center gap-1 rounded-full border border-white/20 bg-black/25 p-1 backdrop-blur">
                        <button
                          type="button"
                          onClick={() => onAddSubcategory(category)}
                          aria-label={`إضافة قسم فرعي داخل ${category.nameAr}`}
                          className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-white/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCategory(category)}
                          aria-label={`تعديل قسم ${category.nameAr}`}
                          className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-white/20"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(category.id)}
                          disabled={isBlocked}
                          aria-label={`حذف قسم ${category.nameAr}`}
                          title={
                            isBlocked
                              ? "لا يمكن حذف قسم يحتوي على منتجات أو أقسام فرعية"
                              : "حذف القسم"
                          }
                          className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-rose-500/80 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {isBlocked ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="absolute inset-x-3 bottom-3">
                      <h3 className="truncate text-base font-bold text-white drop-shadow-sm">
                        {category.nameAr}
                      </h3>
                      <p className="truncate text-[11px] text-white/70" dir="ltr">
                        {category.name}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 p-3.5">
                    {children.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {children.slice(0, 4).map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => setSelectedCategoryId(child.id)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
                              selectedCategoryId === child.id
                                ? "border-[var(--z-accent-strong)] bg-[var(--z-accent-soft)] text-[var(--z-primary)]"
                                : "border-[var(--z-border)] bg-[var(--z-surface-muted)] text-[var(--z-text-muted)] hover:border-[var(--z-accent)]"
                            }`}
                          >
                            {child.nameAr}
                            <span className="text-[10px] opacity-60">
                              {(child._count?.products ?? child.productCount ?? 0)}
                            </span>
                          </button>
                        ))}
                        {children.length > 4 && (
                          <span className="inline-flex items-center rounded-full border border-[var(--z-border)] px-2 py-1 text-[10px] text-[var(--z-text-subtle)]">
                            +{children.length - 4}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--z-text-subtle)]">
                        لا توجد أقسام فرعية بعد
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setSelectedCategoryId(category.id)}
                        className={`h-9 flex-1 gap-1.5 text-xs ${
                          isSelected
                            ? "bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
                            : "bg-[var(--z-surface-muted)] text-[var(--z-primary)] hover:bg-[var(--z-accent-soft)]"
                        }`}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        {isSelected ? "معروض الآن" : "عرض المنتجات"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onAddSubcategory(category)}
                        className="h-9 gap-1 border-[var(--z-border)] text-[11px] text-[var(--z-text-muted)]"
                      >
                        <FolderTree className="h-3.5 w-3.5" />
                        فرعي
                      </Button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>

      {/* ===== المنتجات ===== */}
      <section aria-labelledby="catalog-products-title" className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2
              id="catalog-products-title"
              className="flex items-center gap-2 text-base font-bold text-[var(--z-primary)]"
            >
              <ShoppingBag className="h-4 w-4 text-[var(--z-accent-strong)]" />
              المنتجات
              <Badge
                variant="outline"
                className="border-[var(--z-border-gold)] text-[10px] text-[var(--z-accent-strong)]"
              >
                {scopedProducts.length}
              </Badge>
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--z-text-muted)]">
              <span>النطاق الحالي:</span>
              <span className="font-semibold text-[var(--z-primary)]">
                {scopeLabel}
              </span>
              {activeParent && (
                <>
                  <ChevronLeft className="h-3 w-3" />
                  <span>{activeParent.nameAr}</span>
                </>
              )}
              {selectedCategoryId !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("all")}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--z-border)] px-2 py-0.5 text-[10px] font-medium text-[var(--z-text-muted)] transition hover:border-[var(--z-accent)] hover:text-[var(--z-primary)]"
                >
                  <X className="h-3 w-3" />
                  إلغاء التصفية
                </button>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--z-text-subtle)]" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث في المنتجات أو الماركات"
                className="h-10 w-full border-[var(--z-border)] bg-[var(--z-surface)] pr-9 text-sm sm:w-64"
              />
            </div>
            <Button
              type="button"
              onClick={() =>
                onNewProduct(
                  selectedCategoryId === "all" ? undefined : selectedCategoryId,
                )
              }
              className="h-10 shrink-0 gap-2 bg-[var(--z-accent-strong)] text-[var(--z-primary)] hover:brightness-105"
            >
              <Plus className="h-4 w-4" />
              إضافة منتج
            </Button>
          </div>
        </div>

        {/* شرائح تصفية الأقسام */}
        {flat.length > 0 && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                selectedCategoryId === "all"
                  ? "border-[var(--z-primary)] bg-[var(--z-primary)] text-white"
                  : "border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-text-muted)] hover:border-[var(--z-accent)]"
              }`}
            >
              كل المنتجات
            </button>
            {flat.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategoryId(category.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                  selectedCategoryId === category.id
                    ? "border-[var(--z-primary)] bg-[var(--z-primary)] text-white"
                    : "border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-text-muted)] hover:border-[var(--z-accent)]"
                }`}
                style={{ marginInlineStart: category.parentId ? "0.35rem" : 0 }}
              >
                {category.parentId ? "↳ " : ""}
                {category.nameAr}
              </button>
            ))}
          </div>
        )}

        {scopedProducts.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--z-border-strong)] bg-[var(--z-surface)] px-5 py-12 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--z-surface-muted)] text-[var(--z-accent-strong)]">
              {search.trim() ? (
                <Search className="h-8 w-8" />
              ) : (
                <Boxes className="h-8 w-8" />
              )}
            </span>
            <h3 className="mt-4 text-base font-bold text-[var(--z-primary)]">
              {search.trim()
                ? "لا توجد نتائج مطابقة"
                : selectedCategoryId === "all"
                  ? "الكتالوج جاهز لاستقبال أول منتج"
                  : "هذا القسم لا يحتوي على منتجات بعد"}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[var(--z-text-muted)]">
              {search.trim()
                ? "جرّب كلمة بحث أخرى أو ألغِ التصفية لعرض كل المنتجات."
                : "أضف منتجاً وحدد القسم والماركة والصور، وسيظهر هنا وفي المتجر مباشرة."}
            </p>
            {!search.trim() && (
              <Button
                type="button"
                onClick={() =>
                  onNewProduct(
                    selectedCategoryId === "all" ? undefined : selectedCategoryId,
                  )
                }
                className="mt-5 h-10 gap-2 bg-[var(--z-primary)] text-white hover:bg-[var(--z-primary-soft)]"
              >
                <Plus className="h-4 w-4" />
                إضافة منتج
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {scopedProducts.map((product, index) => {
              const discount =
                product.originalPrice && product.originalPrice > product.price
                  ? Math.round((1 - product.price / product.originalPrice) * 100)
                  : 0;

              return (
                <motion.article
                  key={product.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(index * 0.02, 0.2) }}
                  className="group overflow-hidden rounded-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-sm transition hover:-translate-y-0.5 hover:shadow-[var(--z-shadow)]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[var(--z-surface-muted)]">
                    {product.mainImage ? (
                      <OptimizedImage
                        src={product.mainImage}
                        alt={product.nameAr}
                        fill
                        sizes="(max-width: 639px) 100vw, (max-width: 1279px) 50vw, 25vw"
                        className="object-cover transition duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-[var(--z-text-subtle)]">
                        <ImageIcon className="h-8 w-8" />
                      </div>
                    )}

                    <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        {product.isFeatured && (
                          <Badge className="border-0 bg-[var(--z-accent-strong)] text-[10px] text-[var(--z-primary)]">
                            <Star className="ml-1 h-3 w-3 fill-current" />
                            مميز
                          </Badge>
                        )}
                        {discount > 0 && (
                          <Badge className="border-0 bg-[var(--z-rose)] text-[10px] text-white">
                            -{discount}%
                          </Badge>
                        )}
                        {!product.isActive && (
                          <Badge className="border-0 bg-slate-600 text-[10px] text-white">
                            غير نشط
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 rounded-full border border-white/20 bg-black/30 p-1 backdrop-blur">
                        <button
                          type="button"
                          onClick={() => onToggleFeatured(product)}
                          aria-label={
                            product.isFeatured
                              ? `إزالة تمييز ${product.nameAr}`
                              : `تمييز ${product.nameAr}`
                          }
                          className={`grid h-7 w-7 place-items-center rounded-full transition hover:bg-white/20 ${
                            product.isFeatured ? "text-amber-300" : "text-white/90"
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              product.isFeatured ? "fill-current" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          aria-label={`تعديل ${product.nameAr}`}
                          className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-white/20"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(product.id)}
                          aria-label={`حذف ${product.nameAr}`}
                          className="grid h-7 w-7 place-items-center rounded-full text-white/90 transition hover:bg-rose-500/80"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {product.stock <= 0 && product.isActive && (
                      <span className="absolute inset-x-2 bottom-2 rounded-lg bg-black/55 px-2 py-1 text-center text-[10px] font-semibold text-white backdrop-blur">
                        نفد المخزون
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5 p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--z-text-subtle)]">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--z-surface-muted)] px-2 py-0.5">
                        <Tag className="h-2.5 w-2.5" />
                        {product.category?.nameAr || "بدون قسم"}
                      </span>
                      {product.brand && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--z-accent-soft)] px-2 py-0.5 text-[var(--z-accent-strong)]">
                          <BadgeCheck className="h-2.5 w-2.5" />
                          {product.brand.nameAr}
                        </span>
                      )}
                    </div>

                    <h3 className="line-clamp-1 text-sm font-bold text-[var(--z-primary)]">
                      {product.nameAr}
                    </h3>

                    <div className="flex items-end justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-base font-bold text-[var(--z-accent-strong)]">
                          {product.price.toLocaleString("ar-YE")} ر.ي
                        </span>
                        {product.originalPrice &&
                          product.originalPrice > product.price && (
                            <span className="text-[11px] text-[var(--z-text-subtle)] line-through">
                              {product.originalPrice.toLocaleString("ar-YE")}
                            </span>
                          )}
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 border-[var(--z-border)] text-[10px] ${
                          product.stock > 0
                            ? "text-emerald-700"
                            : "text-rose-600"
                        }`}
                      >
                        {product.stock > 0 ? `${product.stock} متوفر` : "نفد"}
                      </Badge>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
