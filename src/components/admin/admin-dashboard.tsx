"use client";
import { getAuthToken } from "@/lib/client-session";

import { useState, useEffect } from "react";
import Link from "next/link";
import { fetchWithAuth, loadMyPermissions } from "@/lib/api-client";
import {
  getGovernorateCapabilities,
  type GovernorateCapabilities,
} from "@/lib/governorate-access";
import { getAllowedPages } from "@/lib/permission-pages";
import { AdminHeader } from "./admin-header";
import { AdminNav } from "./admin-nav";
import { AdminOverview } from "./admin-overview";
import { AdminUserStatsCards } from "./admin-user-stats-cards";
import { StaffTab } from "./staff-tab";
import { AuditLogTab } from "./audit-log-tab";
import themeStyles from "./admin-theme.module.css";
import { AdminOrdersTab } from "./admin-orders-tab";
import { AdminOrdersPanel } from "./admin-orders-panel";
import { AdminUsersTab } from "./admin-users-tab";
import { AdsManager } from "./ads-manager";
import { StorageTab } from "./storage-tab";
import { SettingsTab } from "./settings-tab";
import { AccountingPanel } from "./accounting/accounting-panel";
import { motion, AnimatePresence } from "framer-motion";
import { CatalogTab } from "./tabs/catalog-tab";
import { GovernoratesTab } from "./tabs/governorates-tab";
import { OrderDetailsDialog } from "./dialogs/order-details-dialog";
import { MerchantsTab } from "./tabs/merchants-tab";
import { NotificationBell } from "../layout/notification-bell";
import { MerchantDetailsDialog } from "./dialogs/merchant-details-dialog";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import { useOrderStatusColors } from "./admin-chart-theme";
import {
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { CategoryDialog } from "./dialogs/category-dialog";
import { BrandDialog } from "./dialogs/brand-dialog";
import { ProductFormDialog } from "@/components/shared/product-form-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm, useStepUp } from "@/components/shared/confirm-dialog";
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
import { uploadImage } from "@/lib/upload";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";


interface AdminDashboardProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  onLogout: () => void;
  onViewStore?: () => void;
}

interface Stats {
  users: { total: number; customers: number; agents: number; merchants?: number; captains?: number };
  products: number;
  orders: {
    total: number;
    pending: number;
    processing: number;
    completed: number;
  };
  revenue: number;
}

interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  role: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
  _count: { products: number; orders: number };
}

interface Order {
  id: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  customer: { name: string; email: string; phone: string; address: string };
  items: Array<{
    product: { name: string; nameAr: string };
    quantity: number;
    price: number;
  }>;
  paymentMethod?: string;
  paymentDetails?: any;
}

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image?: string | null;
  parentId?: string | null;
  productCount?: number;
  _count?: { products: number };
  children?: Category[];
}

interface Brand {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  logo?: string | null;
  productCount?: number;
  _count?: { products: number };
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
  category?: Category | null;
  brandId?: string | null;
  brand?: Brand | null;
  createdAt?: string;
}

interface Merchant {
  id: string;
  storeName: string;
  storeType: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  identityCardImage: string;
  jeibWallet: string | null;
  kashWallet: string | null;
  jawaliWallet: string | null;
  transferInfo: string | null;
  isApproved: boolean;
  isActive: boolean;
  commissionAmount: number;
  totalSales: number;
  totalCommission: number;
  createdAt: string;
  user: {
    id: string;
    email: string;
    name: string;
    phone: string;
    isVerified: boolean;
    isActive: boolean;
    createdAt: string;
  };
}

interface Governorate {
  id: string;
  name: string;
  nameAr: string;
  deliveryFee: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  _count?: { orders: number };
}

const decodeHtml = (html: string) => {
  if (typeof window === "undefined") return html;
  const txt = document.createElement("textarea");
  txt.innerHTML = html;
  return txt.value;
};

export function AdminDashboard({
  user,
  onLogout,
  onViewStore,
}: AdminDashboardProps) {
  const confirm = useConfirm();
  const stepUp = useStepUp();
  const isAdmin = user.role === "ADMIN";

  // صفحات لوحة الإدارة المسموحة للمساعد — null تعني الأدمن (كل الصفحات).
  const [allowedTabs, setAllowedTabs] = useState<string[] | null>(isAdmin ? null : []);
  // الموظف المصرّح له بالمحافظات فقط يدخل لوحة مقيّدة على هذا القسم.
  const [isGovernoratesStaff, setIsGovernoratesStaff] = useState(false);
  const [govCapabilities, setGovCapabilities] =
    useState<GovernorateCapabilities>(() =>
      getGovernorateCapabilities([], isAdmin),
    );
  const [activeTab, setActiveTab] = useState(isAdmin ? "overview" : "shipping");
  const [accountingTab, setAccountingTab] = useState("delivered");
  const [stats, setStats] = useState<Stats | null>(null);
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryTree, setCategoryTree] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productDefaultCategoryId, setProductDefaultCategoryId] =
    useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null,
  );
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    nameAr: "",
    slug: "",
    image: "",
    parentId: "",
  });
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [isBrandDialogOpen, setIsBrandDialogOpen] = useState(false);
  const [isSavingBrand, setIsSavingBrand] = useState(false);
  const [brandForm, setBrandForm] = useState({
    name: "",
    nameAr: "",
    slug: "",
    logo: "",
  });
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [merchantStats, setMerchantStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
  });
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(
    null,
  );
  const [isMerchantDialogOpen, setIsMerchantDialogOpen] = useState(false);
  const [merchantFilter, setMerchantFilter] = useState<
    "all" | "pending" | "approved"
  >("all");
  const [governorates, setGovernorates] = useState<Governorate[]>([]);
  const [isLoadingGovernorates, setIsLoadingGovernorates] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const statusColors = useOrderStatusColors();
  const [revenueSeries, setRevenueSeries] = useState<
    { date: string; label: string; value: number }[]
  >([]);
  const [statusChart, setStatusChart] = useState<
    { name: string; value: number; color: string }[]
  >([]);
  const [growth, setGrowth] = useState({
    revenue: 0,
    orders: 0,
    hasBaseline: false,
  });

  const fetchBrands = async () => {
    try {
      const response = await fetchWithAuth("/api/brands", { cache: "no-store" });
      if (!response.ok) {
        console.warn("[admin] تعذر جلب الماركات — الإبقاء على آخر بيانات ناجحة");
        return;
      }
      const data = await response.json();
      setBrands(data.brands || []);
    } catch (error) {
      console.warn("[admin] خطأ جلب الماركات — الإبقاء على آخر بيانات ناجحة:", error);
    }
  };

  // ====== حساب بيانات الرسوم البيانية ونسب النمو (من الطلبات الحقيقية) ======
  const computeCharts = (
  source: Order[],
  statusColors: Record<string, string>,
) => {
    const days = 7;
    const buckets = new Map<string, number>();
    const now = new Date();

    for (let i = days - 1; i >= 0; i -= 1) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      buckets.set(date.toISOString().slice(0, 10), 0);
    }

    // نفس قاعدة الإيراد في /api/stats: لا نُحتسب الطلبات الملغية،
    // ولا طلبات «الدفع عند التسليم» قبل أن تُسلَّم فعلياً.
    const countedRevenueOrders = source.filter(
      (order) =>
        order.status !== "CANCELLED" &&
        (order.paymentMethod !== "cod" ||
          order.status === "DELIVERED" ||
          order.status === "COMPLETED"),
    );

    for (const order of countedRevenueOrders) {
      const key = new Date(order.createdAt).toISOString().slice(0, 10);
      if (buckets.has(key)) {
        buckets.set(key, (buckets.get(key) || 0) + (order.totalAmount || 0));
      }
    }

    setRevenueSeries(
      [...buckets.entries()].map(([date, value]) => ({
        date,
        label: new Intl.DateTimeFormat("ar-YE", { weekday: "short" }).format(
          new Date(date),
        ),
        value,
      })),
    );

    const counts = new Map<string, number>();
    for (const order of source) {
      counts.set(order.status, (counts.get(order.status) || 0) + 1);
    }
    const labels: Record<string, string> = {
      PENDING: "قيد الانتظار",
      PROCESSING: "قيد التجهيز",
      SHIPPED: "تم الشحن",
      DELIVERED: "تم التوصيل",
      COMPLETED: "منجز",
      CANCELLED: "ملغي",
    };
    setStatusChart(
      [...counts.entries()].map(([status, value]) => ({
        name: labels[status] || status,
        value,
        color: statusColors[status] || statusColors.PROCESSING,
      })),
    );

    // نسبة النمو: آخر 14 يوماً مقابل 14 يوماً السابقة
    const day = 86_400_000;
    const nowTs = Date.now();
    const inCurrentWindow = (order: Order) =>
      new Date(order.createdAt).getTime() >= nowTs - 14 * day;
    const inPreviousWindow = (order: Order) => {
      const time = new Date(order.createdAt).getTime();
      return time < nowTs - 14 * day && time >= nowTs - 28 * day;
    };

    const current = source.filter(inCurrentWindow);
    const previous = source.filter(inPreviousWindow);
    const currentRevenue = countedRevenueOrders.filter(inCurrentWindow);
    const previousRevenue = countedRevenueOrders.filter(inPreviousWindow);

    const sum = (list: Order[]) =>
      list.reduce((total, order) => total + (order.totalAmount || 0), 0);
    const percent = (currentValue: number, previousValue: number) =>
      previousValue === 0
        ? currentValue > 0
          ? 100
          : 0
        : Math.round(((currentValue - previousValue) / previousValue) * 100);

    setGrowth({
      revenue: percent(sum(currentRevenue), sum(previousRevenue)),
      orders: percent(current.length, previous.length),
      hasBaseline: previous.length > 0,
    });
  };

  const fetchStats = async () => {
    setIsLoading(true);
    try {
      const token = getAuthToken();
      const response = await fetch("/api/stats", {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (response.status === 401) {
        // انتهت الجلسة ⇒ خروج تلقائي (لا تبقى اللوحة ظاهرة)
        onLogout();
        return;
      }
      const data = await response.json();
      if (data.success) setStats(data.stats);
    } catch (error) {
      console.error("Fetch stats error:", error);
    } finally {
      setIsLoading(false);
    }
  };
  const fetchUsers = async () => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch("/api/users", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json();
      setUsers(data.users || []);
    } catch {
      setUsers([]);
    }
  };
  const fetchOrders = async () => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch("/api/orders", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json();
      const list = data.orders || [];
      setOrders(list);
      computeCharts(list, statusColors);
    } catch {
      setOrders([]);
    }
  };
  const fetchCategories = async () => {
    try {
      const response = await fetchWithAuth("/api/categories", { cache: "no-store" });
      if (!response.ok) {
        console.warn("[admin] تعذر جلب الأقسام — الإبقاء على آخر بيانات ناجحة");
        return;
      }
      const data = await response.json();
      setCategories(data.categories || []);
      setCategoryTree(data.tree || []);
    } catch (error) {
      console.warn("[admin] خطأ جلب الأقسام — الإبقاء على آخر بيانات ناجحة:", error);
    }
  };
  const fetchMerchants = async (status?: "pending" | "approved") => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const url = status
        ? `/api/admin/merchants?status=${status}`
        : "/api/admin/merchants";
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json();
      setMerchants(data.merchants || []);
      setMerchantStats(data.stats || { total: 0, pending: 0, approved: 0 });
    } catch {
      setMerchants([]);
    }
  };
  const fetchGovernorates = async () => {
    setIsLoadingGovernorates(true);
    try {
      const response = await fetchWithAuth("/api/governorates?all=true", {
        cache: "no-store",
      });
      if (!response.ok) {
        setGovernorates([]);
        return;
      }
      const data = await response.json();
      setGovernorates(data.success ? data.governorates || [] : []);
    } catch {
      setGovernorates([]);
    } finally {
      setIsLoadingGovernorates(false);
    }
  };
  const openNewCategory = (parent?: Category) => {
    setSelectedCategory(null);
    setCategoryForm({
      name: "",
      nameAr: "",
      slug: "",
      image: "",
      parentId: parent?.id || "",
    });
    setIsCategoryDialogOpen(true);
  };
  const openEditCategory = (category: Category) => {
    setSelectedCategory(category);
    setCategoryForm({
      name: category.name,
      nameAr: category.nameAr,
      slug: category.slug,
      image: category.image || "",
      parentId: category.parentId || "",
    });
    setIsCategoryDialogOpen(true);
  };
  const resetCategoryForm = () => {
    setCategoryForm({
      name: "",
      nameAr: "",
      slug: "",
      image: "",
      parentId: "",
    });
    setSelectedCategory(null);
  };
  const handleSaveCategory = async () => {
    if (!categoryForm.name || !categoryForm.nameAr) {
      toast.error("خطأ", "يرجى ملء اسم التصنيف بالعربي والإنجليزي");
      return;
    }
    setIsSavingCategory(true);
    try {
      const url = "/api/categories";
      const method = selectedCategory ? "PUT" : "POST";
      const body = selectedCategory
        ? { id: selectedCategory.id, ...categoryForm }
        : categoryForm;
      const response = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (data.success) {
        toast.success("تم", selectedCategory ? "تم تحديث القسم" : "تم إنشاء القسم");
        setIsCategoryDialogOpen(false);
        resetCategoryForm();
        fetchCategories();
        fetchProducts();
      } else {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setIsSavingCategory(false);
    }
  };
  const handleDeleteCategory = async (categoryId: string) => {
    const category = categories.find((item) => item.id === categoryId);
    const confirmed = await confirm({
      title: "تأكيد حذف القسم",
      description:
        "لن يُحذف أي قسم يحتوي على منتجات أو أقسام فرعية. احذف أو انقل المحتوى أولاً.",
      confirmText: "حذف القسم",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const response = await fetchWithAuth(
        `/api/categories?categoryId=${categoryId}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (data.success) {
        toast.success("تم", `تم حذف قسم «${category?.nameAr || ""}»`);
        fetchCategories();
        fetchProducts();
      } else {
        toast.error("تعذّر الحذف", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    }
  };
  const openNewBrand = () => {
    setSelectedBrand(null);
    setBrandForm({ name: "", nameAr: "", slug: "", logo: "" });
    setIsBrandDialogOpen(true);
  };
  const openEditBrand = (brand: Brand) => {
    setSelectedBrand(brand);
    setBrandForm({
      name: brand.name,
      nameAr: brand.nameAr,
      slug: brand.slug,
      logo: brand.logo || "",
    });
    setIsBrandDialogOpen(true);
  };
  const resetBrandForm = () => {
    setBrandForm({ name: "", nameAr: "", slug: "", logo: "" });
    setSelectedBrand(null);
  };
  const handleSaveBrand = async () => {
    if (!brandForm.name.trim() || !brandForm.nameAr.trim()) {
      toast.error("بيانات ناقصة", "اسم الماركة بالعربي والإنجليزي مطلوب");
      return;
    }
    setIsSavingBrand(true);
    try {
      const response = await fetchWithAuth(
        selectedBrand ? `/api/brands/${selectedBrand.id}` : "/api/brands",
        {
          method: selectedBrand ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(brandForm),
        },
      );
      const data = await response.json();
      if (data.success) {
        toast.success(
          "تم",
          selectedBrand ? "تم تحديث الماركة" : "تمت إضافة الماركة",
        );
        setIsBrandDialogOpen(false);
        resetBrandForm();
        fetchBrands();
        fetchProducts();
      } else {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء حفظ الماركة");
    } finally {
      setIsSavingBrand(false);
    }
  };
  const handleDeleteBrand = async (brandId: string) => {
    const brand = brands.find((item) => item.id === brandId);
    const confirmed = await confirm({
      title: "حذف الماركة",
      description:
        "لا يمكن حذف ماركة مرتبطة بمنتجات. أزل الماركة من منتجاتها أولاً.",
      confirmText: "حذف الماركة",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const response = await fetchWithAuth(`/api/brands/${brandId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (data.success) {
        toast.success("تم", `تم حذف ماركة «${brand?.nameAr || ""}»`);
        fetchBrands();
        fetchProducts();
      } else {
        toast.error("تعذّر الحذف", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء حذف الماركة");
    }
  };

  const handleMerchantApproval = async (
    merchantId: string,
    approved: boolean,
    commissionAmount?: number,
  ) => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch(
        `/api/admin/merchants/${merchantId}/approve`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ approved, commissionAmount }),
        },
      );
      const data = await response.json();
      if (data.success) {
        toast.info("تم");
        fetchMerchants(merchantFilter === "all" ? undefined : merchantFilter);
      } else {
        toast.error("خطأ");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    }
  };
  const fetchProducts = async () => {
    try {
      const response = await fetchWithAuth("/api/products?all=true", { cache: "no-store" });
      if (!response.ok) {
        console.warn("[admin] تعذر جلب المنتجات — الإبقاء على آخر بيانات ناجحة");
        return;
      }
      const data = await response.json();
      setProducts(data.products || []);
    } catch (error) {
      console.warn("[admin] خطأ جلب المنتجات — الإبقاء على آخر بيانات ناجحة:", error);
    }
  };
  const refreshCatalog = () => {
    void fetchProducts();
    void fetchCategories();
    void fetchBrands();
  };
  useEffect(() => {
    void Promise.resolve().then(() => {
      if (activeTab === "users" && users.length === 0) fetchUsers();
      if (activeTab === "orders" && orders.length === 0) fetchOrders();
      if (activeTab === "shipping" && (isAdmin || isGovernoratesStaff))
        void fetchGovernorates();
      // الكاتالوج يُجلب عند فتح تبويبه — لا يعتمد على نجاح جلب التحميل الأولي فقط.
      if (activeTab === "catalog") refreshCatalog();
    });
  }, [activeTab, users.length, orders.length, isAdmin, isGovernoratesStaff]);
  useEffect(() => {
    if (activeTab !== "merchants") return;
    void Promise.resolve().then(() => {
      fetchMerchants(merchantFilter === "all" ? undefined : merchantFilter);
    });
  }, [activeTab, merchantFilter]);
  const handleToggleUserStatus = async (userId: string, isActive: boolean) => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch("/api/users", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ userId, isActive }),
      });
      if (response.ok) {
        toast.info("تم");
        fetchUsers();
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء تحديث المستخدم");
    }
  };
  const handleUpdateRole = async (userId: string, newRole: string) => {
    // SEC-028: تغيير دور المستخدم يُبطل كل جلساته — منع تغيير دور المدير الحالي
    // حتى لا يُسجَّل المدير خارجاً تلقائياً أثناء العمل في اللوحة.
    if (userId === user?.id) {
      toast.error("تنبيه", "لا يمكن تغيير دور حسابك الحالي من هنا.");
      return;
    }
    const confirmed = await confirm({
      title: "تأكيد تغيير الرتبة",
      description: "سيتم تغيير رتبة هذا المستخدم إلى رتبة جديدة، وسيتغيّر نطاق وصوله في لوحة الإدارة.",
      confirmText: "تغيير الرتبة",
    });
    if (!confirmed) return;

    const token = getAuthToken();
    const requestChange = () => fetch("/api/users", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ userId, role: newRole }),
    });

    try {
      let response = await requestChange();
      let data = await response.json().catch(() => ({}));

      // إعادة تحقق حساسة: نافذة كلمة مرور ثم إعادة الطلب بدل توست عالق.
      if (!response.ok && data?.error === "STEP_UP_REQUIRED") {
        const password = await stepUp(data?.message || "أدخل كلمة المرور لتأكيد هويتك:");
        if (!password) return;
        const stepUpResponse = await fetch("/api/auth/step-up", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        if (!stepUpResponse.ok) {
          toast.error("تعذّر التحقق", "كلمة المرور غير صحيحة");
          return;
        }
        response = await requestChange();
        data = await response.json().catch(() => ({}));
      }

      if (response.ok) {
        toast.success("تم تحديث الرتبة", "تم تغيير صلاحيات المستخدم بنجاح");
        fetchUsers();
        fetchStats();
      } else {
        toast.error("تعذّر التحديث", data?.message || data?.error || "حدث خطأ أثناء تغيير الرتبة");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء محاولة تغيير الرتبة");
    }
  };
  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch("/api/orders", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ orderId, status }),
      });
      if (response.ok) {
        toast.success("تم", "تم تحديث حالة الطلب");
        fetchOrders();
        fetchStats();
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء تحديث الطلب");
    }
  };
  // إجراء مستقل: رفض إثبات الدفع (لا يلمس status/agentId/totalAmount).
  const handleRejectPaymentProof = async (
    orderId: string,
    reason: string,
  ): Promise<boolean> => {
    try {
      const token = getAuthToken();
      const response = await fetch("/api/orders", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          orderId,
          paymentStatus: "REJECTED",
          rejectionReason: reason,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error("خطأ", data.error || "فشل رفض إثبات الدفع");
        return false;
      }
      toast.success("تم", "تم رفض إثبات الدفع وأُخطرت العميلة بالسبب");
      fetchOrders();
      fetchStats();
      return true;
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء رفض إثبات الدفع");
      return false;
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; className: string }> = {
      PENDING: { label: "قيد الانتظار", className: "bg-yellow-500" },
      PROCESSING: { label: "قيد التجهيز", className: "bg-blue-500" },
      SHIPPED: { label: "تم الشحن", className: "bg-purple-500" },
      DELIVERED: { label: "تم التسليم", className: "bg-green-500" },
      CANCELLED: { label: "ملغي", className: "bg-red-500" },
    };
    const s = statusMap[status] || { label: status, className: "bg-[var(--z-text-muted)]" };
    return <Badge className={s.className}>{s.label}</Badge>;
  };
  const formatCurrency = (amount: number) =>
    `${amount.toLocaleString("ar-YE")} ر.ي`;
  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString("ar-SA", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const openNewProduct = (categoryId?: string) => {
    setSelectedProduct(null);
    setProductDefaultCategoryId(categoryId || "");
    setIsProductDialogOpen(true);
  };
  const openEditProduct = (product: Product) => {
    setSelectedProduct(product);
    setProductDefaultCategoryId(product.categoryId || "");
    setIsProductDialogOpen(true);
  };
  const handleSaveProduct = async (productData: any) => {
    setIsSavingProduct(true);
    try {
      const isEditing = !!selectedProduct;
      const url = isEditing
        ? `/api/products/${selectedProduct.id}`
        : "/api/products";
      const method = isEditing ? "PUT" : "POST";
      const response = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(productData),
      });
      const data = await response.json();
      if (data.success) {
        toast.success(
          "تم",
          isEditing ? "تم تحديث المنتج" : "تمت إضافة المنتج",
        );
        setIsProductDialogOpen(false);
        setSelectedProduct(null);
        setProductDefaultCategoryId("");
        fetchProducts();
        fetchCategories();
        fetchBrands();
        fetchStats();
      } else {
        toast.error("تعذّر الحفظ", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setIsSavingProduct(false);
    }
  };
  const handleDeleteProduct = async (productId: string) => {
    const confirmed = await confirm({
      title: "تأكيد حذف المنتج",
      description: "سيتم حذف هذا المنتج من المتجر نهائياً. لا يمكن التراجع عن هذه الخطوة.",
      confirmText: "حذف المنتج",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const response = await fetchWithAuth(`/api/products?productId=${productId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (data.success) {
        toast.success("تم", "تم حذف المنتج");
        fetchProducts();
        fetchCategories();
        fetchStats();
      } else {
        toast.error("تعذّر الحذف", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    }
  };
  const handleToggleFeatured = async (product: Product) => {
    try {
      const response = await fetchWithAuth(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: !product.isFeatured }),
      });
      const data = await response.json();
      if (data.success) {
        toast.success(
          "تم",
          product.isFeatured ? "أُزيل تمييز المنتج" : "تم تمييز المنتج",
        );
        fetchProducts();
      } else {
        toast.error("تعذّر التحديث", data.error || "حدث خطأ غير متوقع");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء تحديث المنتج");
    }
  };

  // صلاحيات الموظف: تُحمّل من نفس محرك الخادم، وتحدد هل يدخل لوحة مقيّدة.
  // وُضعت بعد تعريف دوال الجلب لتفادي قراءتها قبل تعريفها.
  useEffect(() => {
    let active = true;
    void loadMyPermissions(true).then((list) => {
      if (!active) return;
      const capabilities = getGovernorateCapabilities(list, isAdmin);
      setGovCapabilities(capabilities);

      if (isAdmin) {
        setAllowedTabs(null);
        setIsGovernoratesStaff(false);
        return;
      }

      const pages = getAllowedPages(list);
      setAllowedTabs(pages);
      setIsGovernoratesStaff(
        pages.length === 1 && pages[0] === "shipping" && capabilities.canView
      );
      if (pages.length > 0) {
        setActiveTab((current) => (pages.includes(current) ? current : pages[0]));
      }
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin && !allowedTabs?.length) return;
    void Promise.resolve().then(() => {
      fetchStats();
      fetchCategories();
      fetchOrders();
      fetchUsers();
    });
  }, [isAdmin, allowedTabs]);

  // ⚡ التحديث اللحظي: يغطي كل التبويبات — أي تغيير في المتجر
  // (طلب جديد، منتج، تاجر…) ينعكس على اللوحة فوراً بدون تحديث الصفحة.
  useEffect(() => {
    const refreshVisible = () => {
      if (isGovernoratesStaff) {
        void fetchGovernorates();
        return;
      }
      // حتى لو كان التبويب الحالي "shipping" نحدّث المحافظات ثم نكمل
      // لتحديث الطلبات أيضاً (كان الرجوع المبكر يمنع وصول الطلب للمساعد).
      if (activeTab === "shipping") {
        void fetchGovernorates();
      }
      if (!isAdmin && !allowedTabs?.length) return;
      fetchStats();
      fetchOrders();
      if (activeTab === "catalog") {
        fetchProducts();
        fetchCategories();
        fetchBrands();
      }
      if (activeTab === "users") fetchUsers();
      if (activeTab === "merchants")
        fetchMerchants(merchantFilter === "all" ? undefined : merchantFilter);
    };

    const unsubscribeStore = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      () => {
        refreshVisible();
      },
      { onReconnect: () => refreshVisible() },
    );

    const unsubscribeUser = subscribeToChannel(
      CHANNELS.user(user.id),
      "user:notification",
      () => {
        refreshVisible();
      },
      { onReconnect: () => refreshVisible() },
    );

    // إسناد الطلب للمساعد يُرسل "order:updated" لا "user:notification" —
    // نستمع إليه صراحةً كي تظهر الطلبات فوراً دون انتظار إشعار آخر.
    const unsubscribeOrder = subscribeToChannel(
      CHANNELS.user(user.id),
      "order:updated",
      () => {
        void fetchOrders();
      },
      { onReconnect: () => void fetchOrders() },
    );

    return () => {
      unsubscribeStore();
      unsubscribeUser();
      unsubscribeOrder();
    };
  }, [user.id, activeTab, merchantFilter, isAdmin, isGovernoratesStaff, allowedTabs]);


  const TAB_TITLES: Record<string, string> = {
    overview: "نظرة عامة",
    orders: "الطلبات",
    users: "المستخدمون",
    staff: "الصلاحيات والأدوار",
    audit: "سجل التدقيق",
    catalog: "الكتالوج",
    merchants: "التجار",
    shipping: "المحافظات والتوصيل",
    ads: "الإعلانات",
    storage: "التخزين",
    settings: "الإعدادات",
    accounting: "المحاسبة",
  };

  return (
    <div
      data-zadmin
      className={`${themeStyles.zadmin} relative min-h-screen`}
    >
      <div className={themeStyles["zadmin-ambient"]} aria-hidden="true" />
      <div className={themeStyles["zadmin-shell"]}>
        {/* ====== الشريط الجانبي — سطح المكتب (عمود على اليمين في RTL) ====== */}
        <aside
          className={`${themeStyles["zadmin-nav"]} hidden lg:flex lg:h-screen lg:sticky lg:top-0 lg:flex-col lg:gap-5 lg:overflow-y-auto lg:p-5`}
        >
          <Link
            href="/"
            className={`${themeStyles["zadmin-brand"]} ${themeStyles["zadmin-focus"]} px-1 pt-1`}
          >
            <span
              className={themeStyles["zadmin-brand-mark"]}
              aria-hidden="true"
            >
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold text-[var(--z-primary)]">
                لوحة الإدارة
              </span>
              <span className="block text-[11px] text-[var(--z-text-subtle)]">
                زينة ستور
              </span>
            </span>
          </Link>

          <AdminNav
            activeTab={activeTab}
            onSelect={(value) => {
              setActiveTab(value);
              if (value === "accounting") setAccountingTab("delivered");
            }}
            allowedTabs={allowedTabs ?? undefined}
            onViewStore={() => {
              onViewStore?.();
              setIsSidebarOpen(false);
            }}
          />

        </aside>

        {/* ====== المحتوى ====== */}
        <div className={themeStyles["zadmin-main"]}>
          <AdminHeader
            user={user}
            title={TAB_TITLES[activeTab] || "لوحة الإدارة"}
            navOpen={isSidebarOpen}
            onOpenNav={() => setIsSidebarOpen((open) => !open)}
            onLogout={onLogout}
            onViewStore={onViewStore}
          />

          <main className="mx-auto w-full max-w-[1500px] flex-1 px-3 py-4 sm:px-4 lg:px-6 lg:py-6">
            <Tabs
              value={activeTab}
              onValueChange={(value) => {
                setActiveTab(value);
                if (value === "accounting") setAccountingTab("delivered");
                if (value === "catalog") refreshCatalog();
              }}
              dir="rtl"
            >
          {/* Overview Tab */}
          <TabsContent value="overview">
            <AdminUserStatsCards
              users={stats?.users}
              onSelect={(role) => {
                setUserRoleFilter(role);
                setActiveTab("users");
              }}
            />
            <div className="mt-4">
            <AdminOverview
              loading={isLoading}
              stats={stats}
              orders={orders}
              users={users}
              revenueSeries={revenueSeries}
              statusChart={statusChart}
              growth={growth}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
              onNavigate={setActiveTab}
              onRevenueClick={() => {
                setAccountingTab("summary");
                setActiveTab("accounting");
              }}
            />
            </div>
          </TabsContent>
                    <TabsContent value="users">
            <AdminUsersTab
              users={users}
              initialRole={userRoleFilter}
              onRefresh={fetchUsers}
              handleToggleUserStatus={handleToggleUserStatus}
              handleUpdateRole={handleUpdateRole}
              formatDate={formatDate}
            />
          </TabsContent>
          <TabsContent value="staff">
            <StaffTab />
          </TabsContent>
          <TabsContent value="audit">
            <AuditLogTab />
          </TabsContent>
          <TabsContent value="orders">
            <AdminOrdersPanel
              orders={orders}
              onRefresh={fetchOrders}
              onUpdateStatus={handleUpdateOrderStatus}
              onRejectPaymentProof={handleRejectPaymentProof}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
              getStatusBadge={getStatusBadge}
              loading={isLoading}
            />
          </TabsContent>
          <TabsContent value="catalog">
            <CatalogTab
              categories={categoryTree}
              brands={brands}
              products={products}
              onRefresh={() => {
                fetchProducts();
                fetchCategories();
                fetchBrands();
              }}
              onNewCategory={() => openNewCategory()}
              onAddSubcategory={(parent) => openNewCategory(parent)}
              onEditCategory={openEditCategory}
              onDeleteCategory={handleDeleteCategory}
              onNewProduct={openNewProduct}
              onEditProduct={openEditProduct}
              onDeleteProduct={handleDeleteProduct}
              onToggleFeatured={handleToggleFeatured}
              onNewBrand={openNewBrand}
              onEditBrand={openEditBrand}
              onDeleteBrand={handleDeleteBrand}
            />
          </TabsContent>
          <TabsContent value="shipping">
            <GovernoratesTab
              governorates={governorates}
              capabilities={govCapabilities}
              isLoading={isLoadingGovernorates}
              onRefresh={fetchGovernorates}
            />
          </TabsContent>
          <TabsContent value="ads">
            <AdsManager />
          </TabsContent>
          <TabsContent value="storage">
            <StorageTab />
          </TabsContent>
          <TabsContent value="settings">
            <SettingsTab email={user.email} />
          </TabsContent>
          <TabsContent value="accounting">
            <AccountingPanel initialTab={accountingTab} />
          </TabsContent>
          <TabsContent value="merchants">
            <MerchantsTab
              merchants={merchants}
              merchantStats={merchantStats}
              merchantFilter={merchantFilter}
              setMerchantFilter={setMerchantFilter}
              onRefresh={() =>
                fetchMerchants(
                  merchantFilter === "all" ? undefined : merchantFilter,
                )
              }
              onViewDetails={(merchant) => {
                setSelectedMerchant(merchant);
                setIsMerchantDialogOpen(true);
              }}
              onApproval={handleMerchantApproval}
              formatDate={formatDate}
            />
          </TabsContent>
            </Tabs>
          </main>
        </div>
      </div>

      {/* ====== قائمة الجوال (Bottom Sheet) ====== */}
      {isSidebarOpen && (
        <div
          id="zadmin-mobile-nav"
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة لوحة الإدارة"
        >
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setIsSidebarOpen(false)}
            className="absolute inset-0 bg-[rgba(47,39,29,0.45)] backdrop-blur-[2px]"
          />
          <div className="animate-in fade-in-0 slide-in-from-bottom-4 absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] border-t border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-lg)] duration-200">
            <div className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-[var(--z-border-strong)]" />
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-3">
              <h2 className="text-base font-bold text-[var(--z-primary)]">
                أقسام لوحة الإدارة
              </h2>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className={`${themeStyles["zadmin-btn"]} ${themeStyles["zadmin-btn-ghost"]} h-10 min-h-10 px-4 py-1 text-xs`}
              >
                إغلاق
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <AdminNav
                activeTab={activeTab}
                onSelect={(value) => {
                  setActiveTab(value);
                  if (value === "accounting") setAccountingTab("delivered");
                }}
                allowedTabs={allowedTabs ?? undefined}
                onViewStore={() => {
                  onViewStore?.();
                  setIsSidebarOpen(false);
                }}
                variant="sheet"
                onNavigate={() => setIsSidebarOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      <OrderDetailsDialog
        isOpen={!!selectedOrder}
        onOpenChange={(open) => !open && setSelectedOrder(null)}
        order={selectedOrder}
        getStatusBadge={getStatusBadge}
        formatCurrency={formatCurrency}
      />
      <ProductFormDialog
        isOpen={isProductDialogOpen}
        onClose={() => {
          setIsProductDialogOpen(false);
          setSelectedProduct(null);
          setProductDefaultCategoryId("");
        }}
        categories={categories}
        brands={brands}
        selectedProduct={selectedProduct}
        defaultCategoryId={productDefaultCategoryId}
        userId={user.id}
        isSaving={isSavingProduct}
        onSave={handleSaveProduct}
      />
      <CategoryDialog
        isOpen={isCategoryDialogOpen}
        onOpenChange={setIsCategoryDialogOpen}
        categoryForm={categoryForm}
        setCategoryForm={setCategoryForm}
        selectedCategory={selectedCategory}
        categories={categoryTree}
        isSaving={isSavingCategory}
        onSave={handleSaveCategory}
        onReset={resetCategoryForm}
      />
      <BrandDialog
        isOpen={isBrandDialogOpen}
        onOpenChange={setIsBrandDialogOpen}
        brandForm={brandForm}
        setBrandForm={setBrandForm}
        selectedBrand={selectedBrand}
        isSaving={isSavingBrand}
        onSave={handleSaveBrand}
        onReset={resetBrandForm}
      />
      <MerchantDetailsDialog
        isOpen={isMerchantDialogOpen}
        onOpenChange={setIsMerchantDialogOpen}
        merchant={selectedMerchant}
        onApproval={(merchantId, approved) => {
          handleMerchantApproval(merchantId, approved);
          setIsMerchantDialogOpen(false);
        }}
        formatDate={formatDate}
        decodeHtml={decodeHtml}
      />
    </div>
  );
}
