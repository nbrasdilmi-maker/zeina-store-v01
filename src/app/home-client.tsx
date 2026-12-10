"use client";

import { motion, AnimatePresence } from "framer-motion";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import {
  ShoppingCart,
  Heart,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LayoutGrid,
  Star,
  MessageCircle,
  User,
  Phone,
  Mail,
  MapPin,
  Instagram,
  Twitter,
  Facebook,
  LogOut,
  Plus,
  Minus,
  Check,
  Store,
  Sparkles,
  Truck,
  Shield,
  ArrowLeft,
} from "lucide-react";
import { useState, useEffect, Suspense, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AuthModals } from "@/components/auth/auth-modals";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { MerchantDashboard } from "@/components/merchant/merchant-dashboard";
import { MERCHANT_ROLE_FROZEN } from "@/lib/role-freeze";
import { CustomerDashboard } from "@/components/customer/customer-dashboard";
import { CaptainDashboard } from "@/components/captain/captain-dashboard";
import { CartPanel } from "@/components/cart/cart-panel";
import { CheckoutDialog } from "@/components/checkout/checkout-dialog";
import { IslandNavbar } from "@/components/layout/island-navbar";
import { MeadowFooter } from "@/components/layout/meadow-footer";
import { useCart } from "@/contexts/cart-context";
import { useWishlist } from "@/contexts/wishlist-context";
import Link from "next/link";
import { toast } from "@/hooks/use-toast";
import { useSearchParams, useRouter } from "next/navigation";
import CinematicHero, { CinematicHeroContent } from "@/components/shared/cinematic-hero";
import GridMotionHero from "@/components/shared/grid-motion-hero";
import type { GridMotionItem } from "@/components/shared/grid-motion";
import { StoreLoading } from "@/components/store/store-loading";
import { FeaturesStrip } from "@/components/store/features-strip";
import { ReviewsMarquee } from "@/components/store/reviews-marquee";
import { PromoAdsStrip } from "@/components/store/promo-ads-strip";
import { AdSlot } from "@/components/store/ad-slot";
import { NewsRibbon } from "@/components/store/news-ribbon";
import { ProductCard } from "@/components/store/product-card";
import { CategoryBannerSlider } from "@/components/store/category-banner-slider";
import { CategoryCard } from "@/components/store/category-card";
import { ChromaRail } from "@/components/store/chroma-rail";
import { BrandsSection, type StoreBrand } from "@/components/store/brands-section";
import {
  NewArrivalsSection,
  type NewArrivalsConfig,
} from "@/components/store/new-arrivals-section";
import { CategoriesHeader } from "@/components/store/categories-header";
import { ProductsHeader } from "@/components/store/products-header";
import { ProductsSkeleton } from "@/components/store/products-skeleton";
import { ProductsEmpty } from "@/components/store/products-empty";
import { ProductGroup } from "@/components/store/product-group";
import { CategoriesSkeleton } from "@/components/store/categories-skeleton";
import { CategoriesEmpty } from "@/components/store/categories-empty";
import { ProductsViewAll } from "@/components/store/products-view-all";
import {
  clearAuthSession,
  detachPushFromCurrentSession,
  emitAuthChanged,
  endSession,
  isGuestCheckoutEnabled,
  readAnyUser,
  refreshAccessToken,
} from "@/lib/client-session";
import { toPromoAds } from "@/lib/storefront-banners";

/** قراءة آمنة لنقطة كتالوج؛ فشل واحدة لا يُفشل بقية الطلبات المتوازية. */
async function fetchCatalogJson(url: string): Promise<any | null> {
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

// Types
interface UserData {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isVerified: boolean;
}

interface Product {
  id: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  price: number;
  originalPrice?: number;
  mainImage: string;
  stock: number;
  inStock?: boolean;
  isFeatured: boolean;
  categoryId?: string;
  category?: {
    id: string;
    name: string;
    nameAr: string;
    slug?: string;
    parentId?: string | null;
  };
}

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string;
  parentId?: string | null;
  productCount?: number;
  _count?: { products: number };
  children?: Category[];
}

// Animation variants
const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5 },
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};

// WhatsApp number
const WHATSAPP_NUMBER = "967780655615";

/**
 * هيرو «شبكة الصور»: صور المنتجات أولاً دائماً.
 * عند نقصها تُكمَّل من هذه المجموعة المختارة فقط، وعند وفرتها لا تُستخدم أبداً.
 */
const HERO_TARGET_IMAGES = 24;
const HERO_FALLBACK_SOURCES: string[] = [
  "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1596704017254-9b121068fb31?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1631730486572-226d1f595b68?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1585386959984-a4155224a1ad?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1559599101-f09722fb4948?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1457972729786-0411a3b2b626?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1595425964272-fc617fa7d8b9?auto=format&fit=crop&w=800&q=80",
];

/** C1: البيانات الأولى من صفحة الخادم — تبقى الواجهة والتفاعل كما هما. */
export interface HomeInitialData {
  products?: Product[];
  categories?: Category[];
  heroBanners?: any[];
  promoAds?: any[];
  brands?: StoreBrand[];
  newArrivals?: { config: NewArrivalsConfig | null; products: Product[] };
}

// تم تغيير اسم الدالة من export default إلى دالة عادية
/**
 * يقرأ الهوية الحالية من جلسة الكوكي HttpOnly عبر /api/auth/session.
 * يعيد المحاولة 3 مرات قصيرة (بعد عودة OAuth قد تتأخر الجلسة لحظة).
 */
async function loadSessionUser(): Promise<UserData | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const u = data?.user;
        if (u?.id) {
          return {
            id: u.id,
            name: u.name || "",
            email: u.email || "",
            phone: u.phone || "",
            role: u.role || "CUSTOMER",
            isVerified: u.isVerified !== false,
          };
        }
      }
    } catch {
      /* نجرب مرة أخرى */
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return null;
}

function HomeContent(initial: HomeInitialData = {}) {
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeHero, setActiveHero] = useState(0);
  /** تثبيت يدوي للهيرو الحالي — عند النقر على الأسهم يُمسك ساعة كاملة ثم يستأنف التلقائي. */
  const [heroHoldUntil, setHeroHoldUntil] = useState<number | null>(null);
  const [cineSlide, setCineSlide] = useState(0);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // قاعدة صاحب المشروع: التحديث وأيقونة الرئيسية يفتحان المتجر دائماً؛
  // اللوحة تُفتح فقط بإجراء صريح (زر اللوحة أو ?view=dashboard).
  const [viewMode, setViewMode] = useState<"dashboard" | "store">("store");
  // مندوب مخول له بالوصول للمحافظات يدخل لوحة إدارة مقيّدة بهذا القسم فقط.

  // Products and categories state
  const [products, setProducts] = useState<Product[]>(initial.products ?? []);
  const [categories, setCategories] = useState<Category[]>(initial.categories ?? []);
  const [isCategoriesDropdownOpen, setIsCategoriesDropdownOpen] =
    useState(false);

  const [isLoadingProducts, setIsLoadingProducts] = useState(initial.products === undefined);
  const [heroBanners, setHeroBanners] = useState<any[]>(initial.heroBanners ?? []);
  const [promoAds, setPromoAds] = useState<any[]>(initial.promoAds ?? []);
  const [brands, setBrands] = useState<StoreBrand[]>(initial.brands ?? []);
  const [newArrivals, setNewArrivals] = useState<{
    config: NewArrivalsConfig | null;
    products: Product[];
  }>(initial.newArrivals ?? { config: null, products: [] });

  // تجميع المنتجات حسب القسم الرئيسي
  const groupedProducts = useMemo(() => {
    const parentById = new Map<string, Category>();
    for (const parent of categories) {
      parentById.set(parent.id, parent);
      const visit = (children: Category[]) => {
        for (const child of children) {
          parentById.set(child.id, parent);
          visit(child.children || []);
        }
      };
      visit(parent.children || []);
    }
    const groups = new Map<string, { category: Category | null; items: Product[] }>();
    for (const product of products) {
      const categoryId = product.category?.id || product.categoryId;
      const parent = categoryId ? parentById.get(categoryId) || null : null;
      const key = parent?.id || "__other__";
      const entry = groups.get(key) || { category: parent, items: [] };
      entry.items.push(product);
      groups.set(key, entry);
    }
    const ordered = [...groups.values()].filter((g) => g.items.length > 0);
    ordered.sort((a, b) => {
      if (!a.category) return 1;
      if (!b.category) return -1;
      const orderA = categories.findIndex((c) => c.id === a.category?.id);
      const orderB = categories.findIndex((c) => c.id === b.category?.id);
      return orderA - orderB;
    });
    return ordered;
  }, [products, categories]);

  // بنرات الواجهة المرفوعة من الإدارة — تُعرض كما هي عبر شريط الإعلانات الحالي.
  const bannerAds = useMemo(() => toPromoAds(heroBanners), [heroBanners]);

  // صور المنتجات للهيرو — أولوية كاملة لصور المتجر الفريدة حتى الهدف،
  // ثم إكمال من المجموعة المختارة فقط عند النقص (وتظهر وحدها إن غابت المنتجات).
  const heroImages = useMemo<GridMotionItem[]>(() => {
    const seen = new Set<string>();
    const images: GridMotionItem[] = [];
    for (const product of products) {
      if (images.length >= HERO_TARGET_IMAGES) break;
      const src = product.mainImage;
      if (!src || seen.has(src)) continue;
      seen.add(src);
      images.push({ src, alt: product.nameAr || product.name });
    }
    if (images.length < HERO_TARGET_IMAGES) {
      let attempts = 0;
      let index = 0;
      const maxAttempts = HERO_FALLBACK_SOURCES.length * 2;
      while (images.length < HERO_TARGET_IMAGES && attempts < maxAttempts) {
        const src = HERO_FALLBACK_SOURCES[index % HERO_FALLBACK_SOURCES.length];
        index += 1;
        attempts += 1;
        if (seen.has(src)) continue;
        seen.add(src);
        images.push({ src, alt: "" });
      }
    }
    return images;
  }, [products]);

  // سجل الهيروهات — إضافة هيرو جديد مستقبلاً = إضافة عنصر واحد هنا فقط.
  const heroes = [
    <CinematicHero key="cinematic" backgroundOnly slide={cineSlide} onSlideChange={setCineSlide} />,
    <GridMotionHero key="grid-motion" images={heroImages} hideContent />,
  ];

  /** أسهم الهيرو: انتقال فوري للهيرو المجاور وتثبيته ساعة كاملة. */
  const goHero = (direction: 1 | -1) => {
    setActiveHero((prev) => (prev + direction + heroes.length) % heroes.length);
    setHeroHoldUntil(Date.now() + 60 * 60 * 1000);
  };

  const handleAddToCart = (product: Product, event?: React.MouseEvent) => {
    event?.stopPropagation();
    addToCart({
      productId: product.id,
      name: product.name,
      nameAr: product.nameAr,
      price: product.price,
      originalPrice: product.originalPrice,
      image: product.mainImage,
      quantity: 1,
      stock: product.stock || 20,
    });
    toast({
      title: "تمت الإضافة إلى السلة",
      description: `تمت إضافة «${product.nameAr}» إلى سلة التسوق`,
    });
  };

  // Cart and Wishlist
  const {
    state: cartState,
    addItem: addToCart,
    clearCart,
  } = useCart();
  const { isInWishlist, toggleItem: toggleWishlist } = useWishlist();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  // Search params and router for OAuth callback
  const searchParams = useSearchParams();
  const router = useRouter();

  // Handle Google OAuth callback
  useEffect(() => {
    const auth = searchParams.get("auth");
    const errorMessage = searchParams.get("message");

    // Handle OAuth error
    if (auth === "error" && errorMessage) {
      toast({
        title: "خطأ",
        description: decodeURIComponent(errorMessage),
        variant: "destructive",
      });
      router.replace("/");
      return;
    }

    // Handle OAuth success: الهوية تُقرأ من جلسة الكوكي HttpOnly لا من الرابط
    if (auth === "success") {
      void (async () => {
        const userData = await loadSessionUser();
        router.replace("/");
        if (!userData) {
          toast({
            title: "تعذّر إكمال تسجيل الدخول",
            description: "حدّث الصفحة وحاول مجدداً",
            variant: "destructive",
          });
          return;
        }

        // A regular OAuth login replaces any active demo identity.
        // AUD-1A-04: نفكّ ربط إشعارات الجهاز عن الحساب السابق أولاً.
        await detachPushFromCurrentSession().catch(() => undefined);
        clearAuthSession();
        // ذاكرة توافقية للمكوّنات القديمة — المصدر الفعلي يبقى كوكي الجلسة.
        localStorage.setItem("user", JSON.stringify(userData));
        emitAuthChanged();
        setUser(userData);

        toast({
          title: "مرحباً بك",
          description: `تم تسجيل الدخول بنجاح - ${userData.name}`,
        });
      })();
    }
  }, [searchParams, router]);

  useEffect(() => {
    // The floating role switcher and guest checkout both use the same
    // storage contract. `readAnyUser` also mirrors demo tokens for APIs.
    const timeout = setTimeout(() => {
      const stored = readAnyUser();
      if (stored) {
        setUser({
          id: stored.id,
          name: stored.name,
          email: stored.email,
          phone: stored.phone || "",
          role: stored.role,
          isVerified: stored.isVerified !== false,
        });
        // Guests keep shopping; demo roles open their dashboard.
        if (stored.isGuest) setViewMode("store");
      }
      setIsLoading(false);

      // مصدر الحقيقة: جلسة الكوكي HttpOnly من الخادم تتقدّم على localStorage.
      // localStorage يبقى ذاكرة توافقية فقط للمكوّنات القديمة والزوار.
      void (async () => {
        const applySessionUser = (u: any) => {
          const sessionUser: UserData = {
            id: u.id,
            name: u.name || "",
            email: u.email || "",
            phone: u.phone || "",
            role: u.role || "CUSTOMER",
            isVerified: u.isVerified !== false,
          };
          localStorage.setItem("user", JSON.stringify(sessionUser));
          setUser(sessionUser);
        };
        const clearIfNoSession = () => {
          // الخادم قال لا جلسة: الهوية المحلية القديمة لا تحيي اللوحة أبداً.
          clearAuthSession();
          setUser(null);
        };
        try {
          let res = await fetch("/api/auth/session", { credentials: "include", cache: "no-store" });
          if (!res.ok) {
            // Access منتهٍ مع Refresh صالح؟ جرّب التجديد مرة واحدة قبل أي مسح.
            const refreshed = await refreshAccessToken().catch(() => null);
            if (!refreshed) {
              clearIfNoSession();
              return;
            }
            res = await fetch("/api/auth/session", { credentials: "include", cache: "no-store" });
            if (!res.ok) {
              clearIfNoSession();
              return;
            }
          }
          const data = await res.json().catch(() => null);
          const u = data?.user;
          if (!u?.id) {
            clearIfNoSession();
            return;
          }
          applySessionUser(u);
        } catch {
          // خطأ شبكة عابر: أبقِ الهوية المحلية المتفائلة كما هي دون مسح.
        }
      })();
    }, 0);

    return () => clearTimeout(timeout);
  }, []);

  // ✅ رادار التقاط أمر فتح لوحة التحكم من شريط الجوال السفلي (محدث وذكي)
  useEffect(() => {
    if (searchParams.get("view") === "dashboard") {
      void Promise.resolve().then(() => setViewMode("dashboard"));

      // تنظيف الرابط بعد فتح اللوحة لكي لا يعلق المستخدم
      if (typeof window !== "undefined") {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete("view");
        window.history.replaceState({}, "", newUrl.toString());
      }
    }
  }, [searchParams]); // 👈 السر كله هنا! أخبرنا الرادار أن يراقب الـ searchParams دائماً

  // يفتح نافذة تسجيل الدخول عند الضغط على "حسابي" في القائمة السفلية للزائر
  useEffect(() => {
    if (searchParams.get("auth") !== "login") return;

    void Promise.resolve().then(() => {
      setAuthTab("login");
      setIsAuthOpen(true);
    });

    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("auth");
      window.history.replaceState({}, "", newUrl.toString());
    }
  }, [searchParams]);

  // فتح نافذة الدخول فوراً من الهيدر بدون إعادة تحميل الصفحة ولا شاشة تحميل
  useEffect(() => {
    const handleOpenAuth = (event: Event) => {
      event.preventDefault(); // تعليم الشريط بأن الحدث عولج هنا (لا انتقال احتياطي)
      setAuthTab("login");
      setIsAuthOpen(true);
    };
    window.addEventListener("zeina:open-auth", handleOpenAuth);
    return () => window.removeEventListener("zeina:open-auth", handleOpenAuth);
  }, []);

  // Fetch all products (grouped by category), categories, banners, and ads
  useEffect(() => {
    // C1: البيانات الأولى من الخادم — لا جلب مكرراً عند أول تحميل.
    // التحديث اللحظي الانتقائي (refreshStorefront) يبقى فعّالاً كما هو.
    if (initial.products !== undefined) return;
    const fetchData = async () => {
      setIsLoadingProducts(true);
      try {
        // كل نقاط الكتالوج تُطلب معاً بدل انتظار كل واحدة للأخرى.
        const [productsData, categoriesData, bannersData, adsData, brandsData, newArrivalsData] =
          await Promise.all([
            fetchCatalogJson("/api/products"),
            fetchCatalogJson("/api/categories"),
            fetchCatalogJson("/api/banners"),
            fetchCatalogJson("/api/advertisements"),
            fetchCatalogJson("/api/brands"),
            fetchCatalogJson("/api/storefront/new-arrivals"),
          ]);

        if (productsData) setProducts(productsData.products || []);

        if (categoriesData) {
          setCategories(
            categoriesData.tree?.length
              ? categoriesData.tree
              : (categoriesData.categories || []).filter(
                  (category: Category) => !category.parentId,
                ),
          );
        }

        if (bannersData) setHeroBanners(bannersData.banners || []);
        if (adsData) setPromoAds(adsData.advertisements || []);
        if (brandsData) setBrands(brandsData.brands || []);
        if (newArrivalsData) {
          setNewArrivals({
            config: newArrivalsData.config ?? null,
            products: newArrivalsData.products || [],
          });
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setIsLoadingProducts(false);
      }
    };

    fetchData();
  }, []);

      // التبديل التلقائي كل 10 ثوانٍ — يتوقف مؤقتاً أثناء التثبيت اليدوي (ساعة)
    useEffect(() => {
      const timer = setInterval(() => {
        if (heroHoldUntil && Date.now() < heroHoldUntil) return;
        setActiveHero((prev) => (prev + 1) % heroes.length);
      }, 10000); // 10000 مللي ثانية = 10 ثواني
      return () => clearInterval(timer);
    }, [heroHoldUntil]);

  // ⚡ تحديث الواجهة الرئيسية — يخدم البث اللحظي والتحديث اليدوي من الإدارة.
  // L1: عند حدث محدّد نُحدّث الجزء المعني فقط بدل إعادة جلب الست نقاط كلها.
  const refreshStorefront = useCallback(async (only?: string) => {
    const wantsAll = !only || only === "all";
    const wantsProducts = wantsAll || only === "products";
    const wantsCategories = wantsAll || only === "categories";
    const wantsBanners = wantsAll || only === "banners";
    const wantsAds = wantsAll || only === "ads";

    try {
      const [productsData, categoriesData, bannersData, adsData, brandsData, newArrivalsData] =
        await Promise.all([
          wantsProducts ? fetchCatalogJson("/api/products") : Promise.resolve(null),
          wantsCategories ? fetchCatalogJson("/api/categories") : Promise.resolve(null),
          wantsBanners ? fetchCatalogJson("/api/banners") : Promise.resolve(null),
          wantsAds ? fetchCatalogJson("/api/advertisements") : Promise.resolve(null),
          // الماركات و«وصل حديثاً» تتبعان تغيّر المنتجات.
          wantsProducts ? fetchCatalogJson("/api/brands") : Promise.resolve(null),
          wantsProducts
            ? fetchCatalogJson("/api/storefront/new-arrivals")
            : Promise.resolve(null),
        ]);

      if (productsData) setProducts(productsData.products || []);
      if (categoriesData) {
        setCategories(
          categoriesData.tree?.length
            ? categoriesData.tree
            : (categoriesData.categories || []).filter(
                (category: Category) => !category.parentId,
              ),
        );
      }
      if (bannersData) setHeroBanners(bannersData.banners || []);
      if (adsData) setPromoAds(adsData.advertisements || []);
      if (brandsData) setBrands(brandsData.brands || []);
      if (newArrivalsData) {
        setNewArrivals({
          config: newArrivalsData.config ?? null,
          products: newArrivalsData.products || [],
        });
      }
    } catch (error) {
      console.error("Error fetching live updates:", error);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      (data: any) => {
        void refreshStorefront(data?.type || "all");
      },
      { onReconnect: () => void refreshStorefront("all") },
    );
    const onManualRefresh = () => void refreshStorefront("all");
    window.addEventListener("zeina:refresh-store", onManualRefresh);
    return () => {
      unsubscribe();
      window.removeEventListener("zeina:refresh-store", onManualRefresh);
    };
  }, [refreshStorefront]);

  const handleLogout = async () => {
    // خروج كامل: إلغاء جلسة الخادم فعلياً (وكوكيزها) ثم مسح محلي وإخفاء اللوحة
    // وفتح نافذة تسجيل الدخول (بدون إعادة تحميل حتى لا تُغلق النافذة).
    await endSession();
    setUser(null);
    setViewMode("store");
    setAuthTab("login");
    setIsAuthOpen(true);
  };

  const openWhatsApp = (message?: string) => {
    const url = message
      ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
      : `https://wa.me/${WHATSAPP_NUMBER}`;
    window.open(url, "_blank");
  };

  // Show loading
  if (isLoading) {
    return <StoreLoading />;
  }

  // For logged in users - show dashboard or store based on viewMode
  if (user && viewMode === "dashboard") {
    if (user.role === "ADMIN") {
      return (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onViewStore={() => setViewMode("store")}
        />
      );
    }
    if (user.role === "AGENT") {
      // المساعد امتداد للوحة الأدمن: نفس المكوّن والتصميم،
      // مع فلترة الصفحات حسب الصلاحيات الممنوحة.
      return (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onViewStore={() => setViewMode("store")}
        />
      );
    }
    if (user.role === "MERCHANT" && !MERCHANT_ROLE_FROZEN) {
      return (
        <MerchantDashboard
          user={user}
          onLogout={handleLogout}
          onViewStore={() => setViewMode("store")}
        />
      );
    }
    if (user.role === "DELIVERY_AGENT") {
      return (
        <CaptainDashboard
          user={user}
          onLogout={handleLogout}
          onViewStore={() => setViewMode("store")}
        />
      );
    }
    if (user.role === "CUSTOMER") {
      return (
        <>
          <CustomerDashboard
            user={user}
            onLogout={handleLogout}
            onViewStore={() => setViewMode("store")}
          />
          
        </>
      );
    }
  }

  return (
    <div
       className="
          min-h-screen
          flex
          flex-col
          bg-[#F6EFE3]
          bg-[radial-gradient(circle_at_50%_0%,rgba(201,169,98,0.10),transparent_32%),linear-gradient(180deg,#FBF7EF_0%,#F6EFE3_48%,#EFE3D1_100%)]
        "
      >
      {/* Navbar */}
      <IslandNavbar />

      {/* Auth Modals */}
      <AuthModals
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        defaultTab={authTab}
      />

      {/* Cart Panel */}
      <CartPanel
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        user={user}
        onCheckout={() => {
          setIsCartOpen(false);
          if (!user && !isGuestCheckoutEnabled()) {
            setIsAuthOpen(true);
            return;
          }
          setIsCheckoutOpen(true);
        }}
      />

      {/* Checkout Dialog */}
      <CheckoutDialog
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cartState.cart.items}
        userId={user?.id || ""}
        onSessionReady={(guestUser) => {
          setUser(guestUser);
          setViewMode("store");
        }}
        onSuccess={() => {
          clearCart();
        }}
      />

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Section */}
                {/* Hero Section - التبديل التلقائي بين الهيروين */}
                <div className="relative w-full h-[100vh] overflow-hidden">
                  <AnimatePresence>
                    <motion.div
                      key={activeHero}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.2, ease: "easeInOut" }}
                      className="absolute inset-0"
                    >
                      {heroes[activeHero % heroes.length]}
                    </motion.div>
                  </AnimatePresence>
                  {/* محتوى الهيرو السينمائي ثابت فوق الهيروين — لا يتبدل مكانه ولا مقاسه */}
                  <div className="pointer-events-none absolute inset-0 z-10 [&>*]:pointer-events-auto">
                    <CinematicHeroContent
                      slide={cineSlide}
                      onPrev={() => goHero(-1)}
                      onNext={() => goHero(1)}
                      onSelect={setCineSlide}
                    />
                  </div>
                </div>

                <NewsRibbon />

                {bannerAds.length > 0 && (
                  <PromoAdsStrip
                    ads={bannerAds}
                    onOpenLink={(link) => router.push(link)}
                  />
                )}

                <AdSlot slot={1} />
        {/* Categories Section */}
        <section
            className="
              relative
              overflow-hidden
              py-16
              md:py-28
              bg-[#F9F3E9]
              bg-[radial-gradient(circle_at_15%_50%,rgba(201,169,98,0.06),transparent_28%),radial-gradient(circle_at_85%_50%,rgba(201,169,98,0.05),transparent_28%)]
            "
          >
            {/* Luxury decorative background */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            >
              {/* Top-right geometric ornament */}
              <div
                className="
                  absolute
                  -right-20
                  -top-20
                  h-64
                  w-64
                  rounded-full
                  border
                  border-[#C9A962]/10
                  bg-[repeating-conic-gradient(from_0deg,rgba(201,169,98,0.045)_0deg,rgba(201,169,98,0.045)_8deg,transparent_8deg,transparent_16deg)]
                  opacity-80
                  blur-[0.2px]
                  md:h-80
                  md:w-80
                "
              >
                <div className="absolute inset-8 rounded-full border border-[#C9A962]/10" />
                <div className="absolute inset-16 rounded-full border border-[#C9A962]/10" />
              </div>

              {/* Bottom-left geometric ornament */}
              <div
                className="
                  absolute
                  -bottom-24
                  -left-24
                  h-72
                  w-72
                  rounded-full
                  border
                  border-[#C9A962]/10
                  bg-[repeating-conic-gradient(from_45deg,rgba(201,169,98,0.035)_0deg,rgba(201,169,98,0.035)_8deg,transparent_8deg,transparent_16deg)]
                  opacity-70
                  md:h-96
                  md:w-96
                "
              >
                <div className="absolute inset-10 rounded-full border border-[#C9A962]/10" />
                <div className="absolute inset-20 rounded-full border border-[#C9A962]/10" />
              </div>

              {/* Soft champagne ambient light */}
              <div
                className="
                  absolute
                  left-1/2
                  top-1/2
                  h-72
                  w-72
                  -translate-x-1/2
                  -translate-y-1/2
                  rounded-full
                  bg-[#C9A962]/[0.025]
                  blur-3xl
                "
              />
            </div>
          <div className="relative z-10 container mx-auto px-4">
                        <CategoriesHeader
              categories={categories}
              open={isCategoriesDropdownOpen}
              setOpen={setIsCategoriesDropdownOpen}
            />

            {isLoadingProducts && categories.length === 0 ? (
              <CategoriesSkeleton />
            ) : categories.length > 0 ? (
              <ChromaRail
                items={categories}
                label="الفئات"
                renderItem={(category) => <CategoryCard category={category} />}
              />
            ) : (
              <CategoriesEmpty />
            )}
          </div>
        </section>

        {/* Brands Section — تسوق حسب الماركة */}
        <BrandsSection brands={brands} />

        {/* New Arrivals Section — وصل حديثاً */}
        <NewArrivalsSection
          config={newArrivals.config}
          products={newArrivals.products}
          onOpenProduct={(id) => router.push(`/products/${id}`)}
          onAddToCart={handleAddToCart}
          onWhatsApp={openWhatsApp}
          onToggleWishlist={toggleWishlist}
          isInWishlist={isInWishlist}
          showToast={toast}
        />

        {/* Products Section - grouped by category */}
        <section
            className="
              relative
              overflow-hidden
              py-20
              md:py-28
              bg-[#F5EDE0]
              bg-[radial-gradient(circle_at_10%_20%,rgba(201,169,98,0.055),transparent_26%),radial-gradient(circle_at_90%_80%,rgba(201,169,98,0.045),transparent_28%),linear-gradient(180deg,#F9F3E9_0%,#F5EDE0_52%,#EFE3D1_100%)]
            "
          >

              {/* Subtle luxury background ornament */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
              >
                <div
                  className="
                    absolute
                    -right-24
                    top-1/3
                    h-72
                    w-72
                    rounded-full
                    border
                    border-[#C9A962]/[0.07]
                    opacity-70
                    md:h-96
                    md:w-96
                  "
                >
                  <div className="absolute inset-10 rounded-full border border-[#C9A962]/[0.06]" />
                  <div className="absolute inset-20 rounded-full border border-[#C9A962]/[0.05]" />
                </div>

                <div
                  className="
                    absolute
                    -left-20
                    bottom-16
                    h-48
                    w-48
                    rounded-full
                    bg-[#C9A962]/[0.025]
                    blur-3xl
                    md:h-64
                    md:w-64
                  "
                />
              </div>

          <div className="relative z-10 container mx-auto px-4">
                        <ProductsHeader />

            {isLoadingProducts ? (
              <ProductsSkeleton />
            ) : products.length === 0 ? (
              <ProductsEmpty variant="no-products" />
            ) : groupedProducts.length === 0 ? (
              <ProductsEmpty variant="no-groups" />
            ) : (
              <div className="space-y-10 md:space-y-14">
                {groupedProducts.map((group, groupIndex) => {
                  const groupId = group.category?.id || "__other__";
                  const slot = groupIndex + 2;
                  return (
                    <div key={groupId} className="space-y-10 md:space-y-14">
                      <ProductGroup
                        group={group}
                        groupIndex={groupIndex}
                        totalGroups={groupedProducts.length}
                        banner={null}
                        variants={fadeInUp}
                        onOpenProduct={(id) => router.push(`/products/${id}`)}
                        onAddToCart={handleAddToCart}
                        onWhatsApp={openWhatsApp}
                        onToggleWishlist={toggleWishlist}
                        isInWishlist={isInWishlist}
                        showToast={toast}
                        onOpenBanner={(link) => router.push(link)}
                      />
                      {slot <= 5 && <AdSlot slot={slot} />}
                    </div>
                  );
                })}
              </div>
            )}

            <ProductsViewAll />
          </div>
        </section>

            

        {/* قسم يجمع بين "لماذا زينة" والتقييمات */}
        <div className="container mx-auto px-4 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <div className="w-full">
              <FeaturesStrip />
            </div>
            <div className="w-full">
              <ReviewsMarquee />
            </div>
          </div>
        </div>
          </main>

          {/* Footer */}
          <MeadowFooter />

      {/* Chat Widget for everyone (Guest or User) */}
      
    </div>
  );
}

// هذا هو المكون الذي يتم تصديره بشكل افتراضي، ويقوم بتغليف المحتوى بـ Suspense
export default function HomePage(initial?: HomeInitialData) {
  return (
    <Suspense fallback={<StoreLoading />}>
      <HomeContent {...initial} />
    </Suspense>
  );
}
