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
import { useState, useEffect, Suspense, useMemo, useRef } from "react";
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
import CinematicHero from "@/components/shared/cinematic-hero";
import MoltenHero from "@/components/shared/molten-hero";
import { ElegantLoading } from "@/components/store/elegant-loading";
import { FeaturesStrip } from "@/components/store/features-strip";
import { ReviewsMarquee } from "@/components/store/reviews-marquee";
import { PromoAdsStrip } from "@/components/store/promo-ads-strip";
import { AdSlot } from "@/components/store/ad-slot";
import { NewsRibbon } from "@/components/store/news-ribbon";
import { ProductCard } from "@/components/store/product-card";
import { CategoryBannerSlider } from "@/components/store/category-banner-slider";
import { ProductStripControls } from "@/components/store/product-strip-controls";
import { CategoryCard } from "@/components/store/category-card";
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
  isGuestCheckoutEnabled,
  readAnyUser,
} from "@/lib/client-session";
import { toPromoAds } from "@/lib/storefront-banners";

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

// تم تغيير اسم الدالة من export default إلى دالة عادية
function HomeContent() {
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeHero, setActiveHero] = useState(0);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [user, setUser] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"dashboard" | "store">("dashboard");
  // مندوب مخول له بالوصول للمحافظات يدخل لوحة إدارة مقيّدة بهذا القسم فقط.

  // Products and categories state
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isCategoriesDropdownOpen, setIsCategoriesDropdownOpen] =
    useState(false);

  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [heroBanners, setHeroBanners] = useState<any[]>([]);
  const [promoAds, setPromoAds] = useState<any[]>([]);
  const [brands, setBrands] = useState<StoreBrand[]>([]);
  const [newArrivals, setNewArrivals] = useState<{
    config: NewArrivalsConfig | null;
    products: Product[];
  }>({ config: null, products: [] });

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

  // تمرير أفقي لشريط القسم (RTL)
  const stripRefsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const progressRefsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const scrollStrip = (groupId: string, direction: 1 | -1) => {
    const el = stripRefsRef.current.get(groupId);
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0) return;
    // تنقّل فوري موثوق (يعمل حتى مع بطء الحركة) — السحب اللمسي يعمل بسلاسة
    const page = el.clientWidth * 0.9;
    const startNorm = Math.abs(el.scrollLeft);
    const targetNorm = Math.min(max, Math.max(0, startNorm + direction * page));
    const isNegative = el.scrollLeft <= 0;
    el.scrollLeft = isNegative ? -targetNorm : targetNorm;
    // تحديث شريط التقدّم مباشرة (قد لا يصل حدث التمرير دائماً)
    const bar = progressRefsRef.current.get(groupId);
    if (bar) {
      bar.style.width = `${Math.max(8, Math.min(100, (targetNorm / max) * 100))}%`;
    }
  };
  const handleStripScroll = (groupId: string, el: HTMLDivElement) => {
    // تحديث مباشر لشريط التقدم بدون إعادة رسم (حتى لا يتوقف التمرير السلس)
    const bar = progressRefsRef.current.get(groupId);
    if (!bar) return;
    const max = el.scrollWidth - el.clientWidth;
    const ratio = max <= 0 ? 0 : Math.abs(el.scrollLeft) / max;
    bar.style.width = `${Math.max(8, Math.min(100, ratio * 100))}%`;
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
    const token = searchParams.get("token");
    const userId = searchParams.get("userId");
    const userName = searchParams.get("userName");
    const userEmail = searchParams.get("userEmail");
    const userRole = searchParams.get("userRole");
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

    // Handle OAuth success
    if (
      auth === "success" &&
      token &&
      userId &&
      userName &&
      userEmail &&
      userRole
    ) {
      const userData: UserData = {
        id: userId,
        name: decodeURIComponent(userName),
        email: userEmail,
        phone: "",
        role: userRole,
        isVerified: true,
      };

      // A regular OAuth login replaces any active demo identity.
      // AUD-1A-04: نفكّ ربط إشعارات الجهاز عن الحساب السابق قبل تثبيت
      // الهوية الجديدة، ثم نكمل تسجيل الدخول.
      void detachPushFromCurrentSession()
        .catch(() => undefined)
        .finally(() => {
          clearAuthSession();

          localStorage.setItem("user", JSON.stringify(userData));
          // SEC-GUIDE 1: التوكن في كوكي HttpOnly أعده خادم Google callback.
          setUser(userData);

          toast({
            title: "مرحباً بك",
            description: `تم تسجيل الدخول بنجاح - ${userData.name}`,
          });

          router.replace("/");
        });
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
    }, 0);

    return () => clearTimeout(timeout);
  }, []);

  // ✅ رادار التقاط أمر فتح لوحة التحكم من شريط الجوال السفلي (محدث وذكي)
  useEffect(() => {
    if (searchParams.get("view") === "dashboard") {
      setViewMode("dashboard");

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

    setAuthTab("login");
    setIsAuthOpen(true);

    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("auth");
      window.history.replaceState({}, "", newUrl.toString());
    }
  }, [searchParams]);

  // فتح نافذة الدخول فوراً من الهيدر بدون إعادة تحميل الصفحة ولا شاشة تحميل
  useEffect(() => {
    const handleOpenAuth = () => {
      setAuthTab("login");
      setIsAuthOpen(true);
    };
    window.addEventListener("zeina:open-auth", handleOpenAuth);
    return () => window.removeEventListener("zeina:open-auth", handleOpenAuth);
  }, []);

  // Fetch all products (grouped by category), categories, banners, and ads
  useEffect(() => {
    const fetchData = async () => {
      setIsLoadingProducts(true);
      try {
        // جلب جميع المنتجات لعرضها مصنّفة حسب الأقسام
        const productsRes = await fetch("/api/products");
        if (productsRes.ok) {
          const productsData = await productsRes.json();
          setProducts(productsData.products || []);
        }

        const categoriesRes = await fetch("/api/categories");
        if (categoriesRes.ok) {
          const categoriesData = await categoriesRes.json();
          setCategories(
            categoriesData.tree?.length
              ? categoriesData.tree
              : (categoriesData.categories || []).filter(
                  (category: Category) => !category.parentId,
                ),
          );
        }

        // 👈 إضافة جلب البنرات هنا
        const bannersRes = await fetch("/api/banners");
        if (bannersRes.ok) {
          const bannersData = await bannersRes.json();
          setHeroBanners(bannersData.banners || []);
        }

        // 👈 إضافة جلب الإعلانات الترويجية هنا
        const adsRes = await fetch("/api/advertisements");
        if (adsRes.ok) {
          const adsData = await adsRes.json();
          setPromoAds(adsData.advertisements || []);
        }

        // الماركات — نفس مصدر إدارة الماركات في لوحة التحكم
        const brandsRes = await fetch("/api/brands");
        if (brandsRes.ok) {
          const brandsData = await brandsRes.json();
          setBrands(brandsData.brands || []);
        }

        // قسم «وصل حديثاً» — إعداد ومنتجات من لوحة التحكم
        const newArrivalsRes = await fetch("/api/storefront/new-arrivals");
        if (newArrivalsRes.ok) {
          const newArrivalsData = await newArrivalsRes.json();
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

      // مؤقت للتبديل بين الهيرو كل 10 ثواني
    useEffect(() => {
      const timer = setInterval(() => {
        setActiveHero((prev) => (prev === 0 ? 1 : 0));
      }, 10000); // 10000 مللي ثانية = 10 ثواني
      return () => clearInterval(timer);
    }, []);

  // ⚡ التحديث اللحظي للواجهة الرئيسية (للزوار والمستخدمين) — Socket.io داخلي
  useEffect(() => {
    const unsubscribe = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      async () => {
        // تحديث المنتجات والتصنيفات في الخلفية (بصمت وبدون ظهور شاشة التحميل)
        try {
          const productsRes = await fetch("/api/products");
          if (productsRes.ok) {
            const productsData = await productsRes.json();
            setProducts(productsData.products || []);
          }

          const categoriesRes = await fetch("/api/categories");
          if (categoriesRes.ok) {
            const categoriesData = await categoriesRes.json();
            setCategories(
              categoriesData.tree?.length
                ? categoriesData.tree
                : (categoriesData.categories || []).filter(
                    (category: Category) => !category.parentId,
                  ),
            );
          }

          // تحديث البنرات لحظياً
          const bannersRes = await fetch("/api/banners");
          if (bannersRes.ok) {
            const bannersData = await bannersRes.json();
            setHeroBanners(bannersData.banners || []);
          }

          // تحديث الإعلانات الترويجية لحظياً
          const adsRes = await fetch("/api/advertisements");
          if (adsRes.ok) {
            const adsData = await adsRes.json();
            setPromoAds(adsData.advertisements || []);
          }

          // تحديث الماركات لحظياً
          const brandsRes = await fetch("/api/brands");
          if (brandsRes.ok) {
            const brandsData = await brandsRes.json();
            setBrands(brandsData.brands || []);
          }

          // تحديث قسم «وصل حديثاً» لحظياً
          const newArrivalsRes = await fetch("/api/storefront/new-arrivals");
          if (newArrivalsRes.ok) {
            const newArrivalsData = await newArrivalsRes.json();
            setNewArrivals({
              config: newArrivalsData.config ?? null,
              products: newArrivalsData.products || [],
            });
          }
        } catch (error) {
          console.error("Error fetching live updates:", error);
        }
      },
    );

    return unsubscribe;
  }, []);

  const handleLogout = () => {
    // خروج كامل: مسح الجلسة + إخفاء لوحة الإدارة + فتح نافذة تسجيل الدخول
    // (بدون إعادة تحميل الصفحة حتى لا تُغلق نافذة الدخول)
    clearAuthSession();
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
    return <ElegantLoading />;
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
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeHero}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1.2, ease: "easeInOut" }}
                      className="absolute inset-0"
                    >
                      {activeHero === 0 ? <MoltenHero /> : <CinematicHero />}
                    </motion.div>
                  </AnimatePresence>  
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
              <motion.div
                variants={staggerContainer}
                initial="initial"
                whileInView="animate"
                viewport={{ once: true }}
                className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5"
              >
                {categories.map((category) => (
                          <CategoryCard
                            key={category.id}
                            category={category}
                            variants={fadeInUp}
                          />
                        ))}
              </motion.div>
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
                        stripRef={(el) => {
                          if (el) stripRefsRef.current.set(groupId, el);
                          else stripRefsRef.current.delete(groupId);
                        }}
                        progressRef={(el) => {
                          if (el) progressRefsRef.current.set(groupId, el);
                          else progressRefsRef.current.delete(groupId);
                        }}
                        onStripScroll={(el) => handleStripScroll(groupId, el)}
                        scrollStrip={(dir) => scrollStrip(groupId, dir)}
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
export default function HomePage() {
  return (
    <Suspense fallback={<ElegantLoading />}>
      <HomeContent />
    </Suspense>
  );
}
