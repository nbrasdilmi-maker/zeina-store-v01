"use client";
import { getAuthToken } from "@/lib/client-session";

import { useState, useEffect } from "react";
import Link from "next/link";
import { fetchWithAuth, hasPermission } from "@/lib/api-client";
import { AdminHeader } from "./admin-header";
import { AdminNav } from "./admin-nav";
import { AdminOverview } from "./admin-overview";
import { AdminToolbar } from "./admin-toolbar";
import themeStyles from "./admin-theme.module.css";
import { AdminOrdersTab } from "./admin-orders-tab";
import { AdminUsersTab } from "./admin-users-tab";
import { AdsManager } from "./ads-manager";
import { StorageTab } from "./storage-tab";
import { motion, AnimatePresence } from "framer-motion";
import { ProductsTab } from "./tabs/products-tab";
import { GovernoratesTab } from "./tabs/governorates-tab";
import { CategoriesTab } from "./tabs/categories-tab";
import { OrderDetailsDialog } from "./dialogs/order-details-dialog";
import { MerchantsTab } from "./tabs/merchants-tab";
import { NotificationBell } from "../layout/notification-bell";
import { MerchantDetailsDialog } from "./dialogs/merchant-details-dialog";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import { useOrderStatusColors } from "./admin-chart-theme";
import {
  ShieldCheck,
  Users,
  ShoppingBag,
  Package,
  DollarSign,
  MessageSquare,
  HardDrive,
  LogOut,
  TrendingUp,
  UserCheck,
  Clock,
  CheckCircle,
  RefreshCw,
  Mail,
  Send,
  Star,
  Tag,
  Home,
  Store,
  MapPin,
  Megaphone,
  Calculator,
  Menu,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { CategoryDialog } from "./dialogs/category-dialog";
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

// (جميع الواجهات (interfaces) كما هي بدون تغيير... تم اختصارها هنا للحفاظ على المساحة، لكن الكود الكامل يحتويها)
// interfaces: AdminDashboardProps, Stats, User, Order, Category, Product, Merchant, Governorate, decodeHtml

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
  users: { total: number; customers: number; agents: number };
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
  image?: string;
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
  images: string;
  stock: number;
  sku?: string;
  isActive: boolean;
  isFeatured: boolean;
  categoryId?: string;
  category?: Category;
  createdAt: string;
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
  // جميع حالات useState والدوال كما هي بدون تغيير
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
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
  const [govForm, setGovForm] = useState({
    name: "",
    nameAr: "",
    deliveryFee: "",
  });
  const [isSavingGov, setIsSavingGov] = useState(false);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [adminQuery, setAdminQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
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

  // (جميع دوال useEffect و fetch كما هي بدون تغيير)
  useEffect(() => {
    fetchStats();
    fetchCategories();
    fetchOrders();
    fetchUsers();
  }, []);
  // ⚡ التحديث اللحظي: يغطي كل التبويبات — أي تغيير في المتجر
  // (طلب جديد، منتج، تاجر…) ينعكس على اللوحة فوراً بدون تحديث الصفحة.
  useEffect(() => {
    const refreshVisible = () => {
      fetchStats();
      fetchOrders();
      if (activeTab === "products") fetchProducts();
      if (activeTab === "categories") fetchCategories();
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
    );

    const unsubscribeUser = subscribeToChannel(
      CHANNELS.user(user.id),
      "user:notification",
      () => {
        refreshVisible();
      },
    );

    return () => {
      unsubscribeStore();
      unsubscribeUser();
    };
  }, [user.id, activeTab, merchantFilter]);

  // تحديث دوري احتياطي (60 ثانية) لضمان التوازن
  useEffect(() => {
    const timer = setInterval(() => refreshAll(true), 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

    for (const order of source) {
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
    const current = source.filter(
      (order) => new Date(order.createdAt).getTime() >= nowTs - 14 * day,
    );
    const previous = source.filter((order) => {
      const time = new Date(order.createdAt).getTime();
      return time < nowTs - 14 * day && time >= nowTs - 28 * day;
    });
    const sum = (list: Order[]) =>
      list.reduce((total, order) => total + (order.totalAmount || 0), 0);
    const percent = (currentValue: number, previousValue: number) =>
      previousValue === 0
        ? currentValue > 0
          ? 100
          : 0
        : Math.round(((currentValue - previousValue) / previousValue) * 100);

    setGrowth({
      revenue: percent(sum(current), sum(previous)),
      orders: percent(current.length, previous.length),
      hasBaseline: previous.length > 0,
    });
  };

  /** تحديث شامل: الإحصائيات + الطلبات + كل البيانات المعروضة */
  const refreshAll = async (silent = false) => {
    if (silent) setIsRefreshing(true);
    try {
      await Promise.all([fetchStats(), fetchOrders(), fetchUsers()]);
      setIsRefreshing(false);
    } catch {
      setIsRefreshing(false);
    }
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
    /* ... بدون تغيير */ try {
      const response = await fetch("/api/categories");
      const data = await response.json();
      setCategories(data.categories || []);
    } catch {
      setCategories([
        { id: "perfumes", name: "Perfumes", nameAr: "عطور", slug: "perfumes" },
        { id: "makeup", name: "Makeup", nameAr: "مكياج", slug: "makeup" },
        {
          id: "accessories",
          name: "Accessories",
          nameAr: "أكسسوارات",
          slug: "accessories",
        },
        { id: "skincare", name: "Skincare", nameAr: "عناية", slug: "skincare" },
      ]);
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
    /* ... بدون تغيير */ try {
      const token = getAuthToken();
      const response = await fetch("/api/governorates", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await response.json();
      if (data.success) setGovernorates(data.governorates);
    } catch {}
  };
  const handleAddGovernorate = async () => {
    /* ... بدون تغيير */ if (
      !govForm.name ||
      !govForm.nameAr ||
      !govForm.deliveryFee
    ) {
      toast.error("خطأ", "يرجى ملء جميع الحقول");
      return;
    }
    setIsSavingGov(true);
    try {
      const token = getAuthToken();
      const response = await fetch("/api/governorates", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(govForm),
      });
      const data = await response.json();
      if (data.success) {
        toast.success("تم", "تم إضافة المحافظة بنجاح");
        setGovForm({ name: "", nameAr: "", deliveryFee: "" });
        fetchGovernorates();
      } else {
        toast.error("خطأ");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setIsSavingGov(false);
    }
  };
  const openNewCategory = () => {
    setSelectedCategory(null);
    setCategoryForm({ name: "", nameAr: "", slug: "", image: "" });
    setIsCategoryDialogOpen(true);
  };
  const openEditCategory = (category: Category) => {
    setSelectedCategory(category);
    setCategoryForm({
      name: category.name,
      nameAr: category.nameAr,
      slug: category.slug,
      image: category.image || "",
    });
    setIsCategoryDialogOpen(true);
  };
  const resetCategoryForm = () => {
    setCategoryForm({ name: "", nameAr: "", slug: "", image: "" });
    setSelectedCategory(null);
  };
  const handleSaveCategory = async () => {
    /* ... بدون تغيير */ if (!categoryForm.name || !categoryForm.nameAr) {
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
        toast.info("تم");
        setIsCategoryDialogOpen(false);
        resetCategoryForm();
        fetchCategories();
      } else {
        toast.error("خطأ");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setIsSavingCategory(false);
    }
  };
  const handleDeleteCategory = async (categoryId: string) => {
    const confirmed = await confirm({
      title: "تأكيد حذف التصنيف",
      description: "سيتم حذف هذا التصنيف وكل المنتجات المرتبطة به. لا يمكن التراجع عن هذه الخطوة.",
      confirmText: "حذف التصنيف",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const response = await fetchWithAuth(`/api/categories?categoryId=${categoryId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (data.success) {
        toast.success("تم", "تم حذف التصنيف");
        fetchCategories();
      } else {
        toast.error("خطأ");
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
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
    /* ... بدون تغيير */ try {
      const response = await fetchWithAuth("/api/products?all=true");
      const data = await response.json();
      setProducts(data.products || []);
    } catch {}
  };
  useEffect(() => {
    if (activeTab === "products" && products.length === 0) fetchProducts();
  }, [activeTab, products.length]);
  useEffect(() => {
    if (activeTab === "users" && users.length === 0) fetchUsers();
    if (activeTab === "orders" && orders.length === 0) fetchOrders();
    if (activeTab === "governorates" && governorates.length === 0)
      fetchGovernorates();
  }, [activeTab, users.length, orders.length, governorates.length]);
  useEffect(() => {
    if (activeTab === "merchants")
      fetchMerchants(merchantFilter === "all" ? undefined : merchantFilter);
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
  const openNewProduct = () => {
    setSelectedProduct(null);
    setIsProductDialogOpen(true);
  };
  const openEditProduct = (product: Product) => {
    setSelectedProduct(product);
    setIsProductDialogOpen(true);
  };
  const handleSaveProduct = async (productData: any) => {
    /* ... بدون تغيير */ setIsSavingProduct(true);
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
        toast.info("تم");
        setIsProductDialogOpen(false);
        setSelectedProduct(null);
        fetchProducts();
        fetchStats();
      } else {
        toast.error("خطأ");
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
        fetchStats();
      }
    } catch {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    }
  };
  const handleToggleFeatured = async (product: Product) => {
    /* ... بدون تغيير */ try {
      const response = await fetchWithAuth("/api/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: product.id,
          isFeatured: !product.isFeatured,
        }),
      });
      if (response.ok) {
        toast.info("تم");
        fetchProducts();
      }
    } catch {}
  };

  const tabItems = [
    { id: "overview", label: "نظرة عامة", icon: TrendingUp },
    { id: "users", label: "المستخدمين", icon: Users },
    { id: "orders", label: "الطلبات", icon: Package },
    { id: "products", label: "المنتجات", icon: ShoppingBag },
    { id: "categories", label: "التصنيفات", icon: Tag },
    {
      id: "merchants",
      label: "التجار",
      icon: Store,
      badge: merchantStats.pending,
    },
    { id: "governorates", label: "المحافظات", icon: MapPin },
    { id: "ads", label: "الواجهة والإعلانات", icon: Megaphone },
    { id: "storage", label: "التخزين", icon: HardDrive },
  ];

  const TAB_TITLES: Record<string, string> = {
    overview: "نظرة عامة",
    orders: "الطلبات",
    users: "المستخدمون",
    products: "المنتجات",
    categories: "التصنيفات",
    merchants: "التجار",
    shipping: "المحافظات",
    ads: "الإعلانات",
    storage: "التخزين",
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
            onSelect={setActiveTab}
            onViewStore={() => {
              onViewStore?.();
              setIsSidebarOpen(false);
            }}
          />

          {/* SEC-029: روابط الأمان — الأجهزة + إعادة التحقق */}
          <div className="mt-auto flex flex-col gap-2 border-t pt-3">
            <Link
              href="/dashboard/devices"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-[var(--z-surface)]"
            >
              <ShieldCheck className="h-4 w-4" />
              أجهزتي والجلسات
            </Link>
            <button
              type="button"
              onClick={async () => {
                const password = window.prompt("أدخل كلمة المرور لتأكيد هويتك:");
                if (!password) return;
                const res = await fetch("/api/auth/step-up", {
                  method: "POST",
                  credentials: "include",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ password }),
                });
                window.alert(res.ok ? "تم التحقق لمدة 5 دقائق" : "تعذّر التحقق — تحقق من كلمة المرور");
              }}
              className="rounded-lg px-3 py-2 text-right text-sm hover:bg-[var(--z-surface)]"
            >
              إعادة التحقق (للعمليات الحساسة)
            </button>
          </div>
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
              onValueChange={setActiveTab}
              dir="rtl"
            >
              <AdminToolbar
                query={adminQuery}
                onQueryChange={setAdminQuery}
                onRefresh={() => refreshAll(true)}
                refreshing={isRefreshing}
                searchHint={
                  activeTab === "users"
                    ? "بحث في المستخدمين"
                    : activeTab === "orders"
                      ? "بحث في الطلبات"
                      : "بحث في الطلبات والمستخدمين"
                }
              />
          {/* Overview Tab */}
          <TabsContent value="overview">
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
            />
          </TabsContent>
                    <TabsContent value="users">
            <AdminUsersTab
              users={users}
              onRefresh={fetchUsers}
              handleToggleUserStatus={handleToggleUserStatus}
              handleUpdateRole={handleUpdateRole}
              formatDate={formatDate}
            />
          </TabsContent>
          <TabsContent value="orders">
            <AdminOrdersTab
              orders={orders}
              onRefresh={fetchOrders}
              onUpdateStatus={handleUpdateOrderStatus}
              onRejectPaymentProof={handleRejectPaymentProof}
              formatCurrency={formatCurrency}
              formatDate={formatDate}
              getStatusBadge={getStatusBadge}
            />
          </TabsContent>
          <TabsContent value="products">
            <ProductsTab
              products={products}
              onRefresh={fetchProducts}
              onNewProduct={openNewProduct}
              onEditProduct={openEditProduct}
              onDeleteProduct={handleDeleteProduct}
              onToggleFeatured={handleToggleFeatured}
            />
          </TabsContent>
          <TabsContent value="categories">
            <CategoriesTab
              categories={categories}
              onRefresh={fetchCategories}
              onNewCategory={openNewCategory}
              onEditCategory={openEditCategory}
              onDeleteCategory={handleDeleteCategory}
            />
          </TabsContent>
          <TabsContent value="shipping">
            <GovernoratesTab
              governorates={governorates}
              govForm={govForm}
              setGovForm={setGovForm}
              isSavingGov={isSavingGov}
              onAddGovernorate={handleAddGovernorate}
              onRefresh={fetchGovernorates}
            />
          </TabsContent>
          <TabsContent value="ads">
            <AdsManager />
          </TabsContent>
          <TabsContent value="storage">
            <StorageTab />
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
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[28px] border-t border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow-lg)]">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--z-border-strong)]" />
            <div className="mb-4 flex items-center justify-between gap-3">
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
            <AdminNav
              activeTab={activeTab}
              onSelect={setActiveTab}
              onViewStore={() => {
                onViewStore?.();
                setIsSidebarOpen(false);
              }}
              variant="sheet"
              onNavigate={() => setIsSidebarOpen(false)}
            />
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
        }}
        categories={categories}
        selectedProduct={selectedProduct}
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
        isSaving={isSavingCategory}
        onSave={handleSaveCategory}
        onReset={resetCategoryForm}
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
