/**
 * Customer Account Dashboard
 * Shows orders, profile, wishlist
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import { ReuploadProofDialog } from "./reupload-proof-dialog";
import { motion } from "framer-motion";
import { useTheme } from "next-themes";
import { NotificationBell } from "../layout/notification-bell";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import {
  User,
  Package,
  Heart,
  LogOut,
  Clock,
  CheckCircle,
  Truck,
  XCircle,
  Eye,
  Loader2,
  Edit,
  Save,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  FileText,
  RefreshCw,
  Sun,
  Moon,
  ChevronDown,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useWishlist } from "@/contexts/wishlist-context";
import { toast } from "@/hooks/use-toast";
import { fetchWithAuth } from "@/lib/api-client";
import Link from "next/link";
import styles from "./customer-dashboard.module.css";
import { OrderTracking } from "./order-tracking";

interface CustomerDashboardProps {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string;
    address?: string;
    isVerified: boolean;
  };
  onLogout: () => void;
  onViewStore?: () => void;
}

interface Order {
  id: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  address: string;
  phone: string;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentDetails?: string;
  deliveryStatus?: string;
  deliveryAgentId?: string | null;
  deliveryAssignedAt?: string | null;
  deliveredAt?: string | null;
  preparedAt?: string | null;
  deliveryFeePaid?: boolean;
  deliveryFeeToCollect?: number;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    price: number;
    product: {
      id: string;
      name: string;
      nameAr: string;
      mainImage: string;
      price: number;
    };
  }>;
  customer?: {
    name: string;
    email: string;
  };
}

export function CustomerDashboard({
  user,
  onLogout,
  onViewStore,
}: CustomerDashboardProps) {
  const [activeTab, setActiveTab] = useState("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isReuploadOpen, setIsReuploadOpen] = useState(false);
  const [orderToReupload, setOrderToReupload] = useState<Order | null>(null);
  const { state: wishlist, removeItem } = useWishlist();
  const [isEditing, setIsEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user.name,
    phone: user.phone,
    address: user.address || "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";

  const activeOrders = useMemo(
    () =>
      orders.filter((order) =>
        ["PENDING", "PROCESSING", "SHIPPED"].includes(order.status),
      ).length,
    [orders],
  );

  const deliveredOrders = useMemo(
    () =>
      orders.filter((order) =>
        ["DELIVERED", "COMPLETED"].includes(order.status),
      ).length,
    [orders],
  );

  // Fetch orders
  useEffect(() => {
    fetchOrders();
  }, [user.id]);

  // ⚡ التحديث اللحظي للزبون: تحديث الطلبات فور تغير حالتها من الإدارة أو وصول إشعار
  useEffect(() => {
    if (!user?.id) return;
    const unsubscribe = subscribeToChannel(
      CHANNELS.user(user.id),
      "user:notification",
      () => {
        // تحديث قائمة الطلبات صامتاً في الخلفية عند وصول الإشعار
        fetchOrders();
      },
    );

    return unsubscribe;
  }, [user?.id]);
  const fetchOrders = async () => {
    setIsLoading(true);
    try {
      // AUD-1A-01: GET /api/orders requires the session identity.
      const response = await fetchWithAuth(`/api/orders?customerId=${user.id}`);
      if (!response.ok) {
        console.error("Error fetching orders: HTTP", response.status);
        setOrders([]);
        toast({
          title: "تعذّر تحميل الطلبات",
          description: "يرجى المحاولة مرة أخرى بعد قليل.",
          variant: "destructive",
        });
        return;
      }
      const data = await response.json();
      setOrders(data.orders || []);
    } catch (error) {
      console.error("Error fetching orders:", error);
      toast({
        title: "تعذّر تحميل الطلبات",
        description: "تحقق من اتصالك بالإنترنت ثم أعد المحاولة.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "PENDING":
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case "PROCESSING":
        return <Package className="h-4 w-4 text-blue-500" />;
      case "SHIPPED":
        return <Truck className="h-4 w-4 text-purple-500" />;
      case "DELIVERED":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "CANCELLED":
        return <XCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Package className="h-4 w-4" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; className: string }> = {
      PENDING: { label: "قيد الانتظار", className: styles.statusPending },
      PROCESSING: { label: "قيد التجهيز", className: styles.statusProcessing },
      SHIPPED: { label: "تم الشحن", className: styles.statusShipped },
      DELIVERED: { label: "تم التسليم", className: styles.statusDelivered },
      CANCELLED: { label: "ملغي", className: styles.statusCancelled },
    };
    const s = statusMap[status] || { label: status, className: styles.statusNeutral };
    return <Badge className={s.className}>{s.label}</Badge>;
  };

  const formatCurrency = (amount: number) => {
    return `${amount.toLocaleString("ar-YE")} ر.ي`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("ar-YE", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handleUpdateProfile = async () => {
    setIsSaving(true);
    try {
      const response = await fetchWithAuth("/api/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          name: profileForm.name,
          phone: profileForm.phone,
          address: profileForm.address,
        }),
      });

      if (response.ok) {
        toast({
          title: "تم التحديث",
          description: "تم تحديث بياناتك بنجاح",
        });
        setIsEditing(false);
        // Update localStorage
        const savedUser = localStorage.getItem("user");
        if (savedUser) {
          const userData = JSON.parse(savedUser);
          userData.name = profileForm.name;
          userData.phone = profileForm.phone;
          userData.address = profileForm.address;
          localStorage.setItem("user", JSON.stringify(userData));
        }
      } else {
        toast({
          title: "لم يتم الحفظ",
          description: "تحقق من البيانات وحاول مرة أخرى.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء التحديث",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className={`${styles.panel} zpanel`}
      data-zpanel=""
      data-customer-panel=""
    >
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerContainer}>
          <div className={styles.headerInner}>
            <div className={styles.brandGroup}>
              <Link
                href="/products"
                className={styles.brand}
                aria-label="زينة — الانتقال إلى المتجر"
              >
                <OptimizedImage
                  src="/zeina-logo-header.webp"
                  alt="زينة"
                  width={600}
                  height={200}
                  sizes="120px"
                  loading="eager"
                  className={styles.brandImg}
                />
              </Link>
              <span className={styles.brandDivider} aria-hidden="true" />
              <span className={styles.brandLabel}>لوحة العميل</span>
            </div>

            <div className={styles.actions}>
              {onViewStore && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onViewStore}
                  className={`${styles.hideMobile} ${styles.outlineBtn} gap-2 px-4`}
                >
                  <Store className="h-4 w-4" />
                  المتجر
                </Button>
              )}

              <NotificationBell userId={user.id} />

              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={styles.accountBtn}
                    aria-label="قائمة الحساب"
                  >
                    <Avatar className={styles.avatar}>
                      <AvatarFallback className="bg-[var(--z-accent)] text-[var(--z-on-cta)]">
                        {user.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <span className={styles.accountName}>{user.name}</span>
                    <ChevronDown
                      className={styles.accountChevron}
                      aria-hidden="true"
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={10}
                  collisionPadding={12}
                  className={styles.accountMenu}
                >
                  <DropdownMenuLabel className={styles.accountMenuHead}>
                    <span className={styles.accountMenuName}>{user.name}</span>
                    <span className={styles.accountMenuEmail}>{user.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {onViewStore && (
                    <DropdownMenuItem
                      className={styles.accountMenuItem}
                      onClick={onViewStore}
                    >
                      <Store className="h-4 w-4" />
                      العودة إلى المتجر
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className={styles.accountMenuItem}
                    onClick={() => setTheme(isDark ? "light" : "dark")}
                  >
                    {isDark ? (
                      <Sun className="h-4 w-4" />
                    ) : (
                      <Moon className="h-4 w-4" />
                    )}
                    {isDark ? "الوضع النهاري" : "الوضع الليلي"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    className={styles.accountMenuItem}
                    onClick={onLogout}
                  >
                    <LogOut className="h-4 w-4" />
                    تسجيل الخروج
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      <div className={styles.content}>
        {/* Welcome + quick summary */}
        <section className={styles.welcome} aria-labelledby="customer-welcome">
          <div className={styles.welcomeCopy}>
            <p className={styles.eyebrow}>لوحة العميل</p>
            <h1 id="customer-welcome" className={styles.welcomeTitle}>
              أهلاً بكِ، {user.name}
            </h1>
            <p className={styles.welcomeHint}>
              تابعي طلباتك، واحفظي منتجاتك المفضلة، وحدّثي بياناتك من مكان واحد.
            </p>
          </div>

          <div className={styles.summaryGrid}>
            <button
              type="button"
              className={styles.summaryCard}
              onClick={() => setActiveTab("orders")}
              aria-label={`عرض الطلبات قيد التنفيذ: ${activeOrders}`}
            >
              <span
                className={`${styles.summaryIcon} ${styles.summaryIconGold}`}
                aria-hidden="true"
              >
                <Package className="h-5 w-5" />
              </span>
              <span className={styles.summaryValue}>{activeOrders}</span>
              <span className={styles.summaryLabel}>قيد التنفيذ</span>
            </button>

            <button
              type="button"
              className={styles.summaryCard}
              onClick={() => setActiveTab("orders")}
              aria-label={`عرض الطلبات التي تم توصيلها: ${deliveredOrders}`}
            >
              <span
                className={`${styles.summaryIcon} ${styles.summaryIconSuccess}`}
                aria-hidden="true"
              >
                <CheckCircle className="h-5 w-5" />
              </span>
              <span className={styles.summaryValue}>{deliveredOrders}</span>
              <span className={styles.summaryLabel}>تم التوصيل</span>
            </button>

            <button
              type="button"
              className={styles.summaryCard}
              onClick={() => setActiveTab("wishlist")}
              aria-label={`عرض قائمة المفضلة: ${wishlist.itemCount}`}
            >
              <span
                className={`${styles.summaryIcon} ${styles.summaryIconNeutral}`}
                aria-hidden="true"
              >
                <Heart className="h-5 w-5" />
              </span>
              <span className={styles.summaryValue}>{wishlist.itemCount}</span>
              <span className={styles.summaryLabel}>المفضلة</span>
            </button>
          </div>
        </section>
        <Tabs value={activeTab} onValueChange={setActiveTab} dir="rtl">
          <TabsList className={styles.tabsList}>
            <TabsTrigger value="orders" className={`${styles.tabTrigger} gap-2`}>
              <Package className="h-4 w-4" />
              طلباتي
            </TabsTrigger>
            <TabsTrigger value="wishlist" className={`${styles.tabTrigger} gap-2`}>
              <Heart className="h-4 w-4" />
              المفضلة ({wishlist.itemCount})
            </TabsTrigger>
            <TabsTrigger value="profile" className={`${styles.tabTrigger} gap-2`}>
              <User className="h-4 w-4" />
              حسابي
            </TabsTrigger>
          </TabsList>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card className={styles.card}>
              <CardHeader>
                <CardTitle className={styles.cardTitle}>طلباتي ({orders.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className={`${styles.loadingBox} flex items-center justify-center`}>
                    <Loader2 className="h-8 w-8 animate-spin text-[var(--z-accent)]" />
                  </div>
                ) : orders.length === 0 ? (
                  <div className={styles.emptyBox}>
                    <Package className="h-14 w-14 mx-auto mb-4 opacity-40" />
                    <p className={styles.muted}>لا توجد طلبات حالياً</p>
                    <Link href="/products" className={`${styles.ctaBtn} mt-4 inline-flex items-center px-5`}>
                      تصفح المنتجات
                    </Link>
                  </div>
                ) : (
                  <div className={styles.ordersGrid}>
                    {orders.map((order) => (
                        <motion.div
                          key={order.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={styles.orderCard}
                        >
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2 min-w-0">
                              {getStatusIcon(order.status)}
                              <span className={styles.orderNumber}>
                                #{order.id.slice(-8)}
                              </span>
                            </div>
                            {getStatusBadge(order.status)}
                          </div>

                          <div className="flex items-center gap-4 mb-3">
                            {order.items.slice(0, 3).map((item, index) => (
                              <div
                                key={index}
                                className="w-12 h-12 rounded-md overflow-hidden"
                              >
                                <OptimizedImage
                                  src={item.product.mainImage}
                                  alt={item.product.nameAr}
                                  width={48}
                                  height={48}
                                  sizes="48px"
                                  className="w-12 h-12 rounded object-cover"
                                />
                              </div>
                            ))}
                            {order.items.length > 3 && (
                              <div className="w-12 h-12 rounded-md bg-[var(--z-surface)] border border-[var(--z-border)] flex items-center justify-center text-xs">
                                +{order.items.length - 3}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className={`text-sm ${styles.muted}`}>
                                {formatDate(order.createdAt)}
                              </p>
                              <p className={styles.price}>
                                {formatCurrency(order.totalAmount)}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedOrder(order)}
                              className={`${styles.outlineBtn} min-h-11`}
                            >
                              <Eye className="h-4 w-4 ml-1" />
                              التفاصيل
                            </Button>
                          </div>
                        </motion.div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Wishlist Tab */}
          <TabsContent value="wishlist">
            <Card className={styles.card}>
              <CardHeader>
                <CardTitle className={styles.cardTitle}>قائمة الأمنيات ({wishlist.itemCount})</CardTitle>
              </CardHeader>
              <CardContent>
                {wishlist.itemCount === 0 ? (
                  <div className={styles.emptyBox}>
                    <Heart className="h-14 w-14 mx-auto mb-4 opacity-40" />
                    <p className={styles.muted}>لم تضف أي منتجات للمفضلة بعد</p>
                    <Link href="/products" className={`${styles.ctaBtn} mt-4 inline-flex items-center px-5`}>
                      اكتشفي المنتجات
                    </Link>
                  </div>
                ) : (
                  <div className={styles.wishlistGrid}>
                    {wishlist.items.map((item) => (
                      <div key={item.productId} className={styles.wishCard}>
                        <div className={styles.wishImageBox}>
                          <OptimizedImage
                            src={item.image}
                            alt={item.nameAr}
                            fill
                            sizes="(max-width: 767px) 50vw, 25vw"
                            className="object-cover"
                          />
                        </div>
                        <div className="p-3">
                          <h4 className={styles.wishName}>{item.nameAr}</h4>
                          <p className={styles.price}>
                            {item.price.toLocaleString("ar-YE")} ر.ي
                          </p>
                        </div>
                        <Button
                          size="icon"
                          variant="destructive"
                          className={styles.removeBtn}
                          aria-label={`حذف ${item.nameAr} من المفضلة`}
                          title="حذف من المفضلة"
                          onClick={() => removeItem(item.productId)}
                        >
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Profile Tab */}
          <TabsContent value="profile">
            <Card className={styles.card}>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className={styles.cardTitle}>معلومات الحساب</CardTitle>
                {!isEditing && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className={`${styles.outlineBtn} min-h-11`}
                  >
                    <Edit className="h-4 w-4 ml-2" />
                    تعديل
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {/* Avatar */}
                  <div className="flex items-center gap-4 mb-6">
                    <Avatar className="w-20 h-20">
                      <AvatarFallback className="bg-[var(--z-accent)] text-[var(--z-on-cta)] text-2xl">
                        {user.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <h3 className="text-xl font-bold">{user.name}</h3>
                      <p className={`${styles.emailText} ${styles.muted}`}>{user.email}</p>
                      {user.isVerified && (
                        <Badge className="bg-[var(--z-success)] mt-1 text-white">
                          <CheckCircle className="h-3 w-3 ml-1" />
                          موثق
                        </Badge>
                      )}
                    </div>
                  </div>

                  <Separator />

                  {/* Form */}
                  <div className={styles.profileGrid}>
                    <div className="space-y-2">
                      <label htmlFor="profile-name" className="text-sm font-medium flex items-center gap-2">
                        <User className="h-4 w-4" />
                        الاسم
                      </label>
                      <Input
                        id="profile-name"
                        autoComplete="name"
                        className={styles.fieldInput}
                        value={profileForm.name}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            name: e.target.value,
                          })
                        }
                        disabled={!isEditing}
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="profile-email" className="text-sm font-medium flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        البريد الإلكتروني
                      </label>
                      <Input id="profile-email" value={user.email} disabled className={styles.fieldInput} />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="profile-phone" className="text-sm font-medium flex items-center gap-2">
                        <Phone className="h-4 w-4" />
                        رقم الهاتف
                      </label>
                      <Input
                        id="profile-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        className={styles.fieldInput}
                        value={profileForm.phone}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            phone: e.target.value,
                          })
                        }
                        disabled={!isEditing}
                      />
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="profile-address" className="text-sm font-medium flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        العنوان
                      </label>
                      <Input
                        id="profile-address"
                        autoComplete="street-address"
                        className={styles.fieldInput}
                        value={profileForm.address}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            address: e.target.value,
                          })
                        }
                        disabled={!isEditing}
                        placeholder="المدينة، الحي"
                      />
                    </div>
                  </div>

                  {isEditing && (
                    <div className={styles.saveRow}>
                      <Button
                        className={styles.ctaBtn}
                        onClick={handleUpdateProfile}
                        disabled={isSaving}
                      >
                        {isSaving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Save className="h-4 w-4 ml-2" />
                            حفظ التغييرات
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        className={`${styles.outlineBtn} flex-1`}
                        onClick={() => {
                          setIsEditing(false);
                          setProfileForm({
                            name: user.name,
                            phone: user.phone,
                            address: user.address || "",
                          });
                        }}
                      >
                        إلغاء
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Order Details Dialog */}
      <Dialog
        open={!!selectedOrder}
        onOpenChange={() => setSelectedOrder(null)}
      >
        <DialogContent className={styles.dialog}>
          <DialogHeader className={styles.dialogHeader}>
            <DialogTitle className={styles.cardTitle}>
              تفاصيل الطلب #{selectedOrder?.id.slice(-8)}
            </DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="flex justify-between items-center gap-2">
                <span className="font-medium">الحالة:</span>
                {getStatusBadge(selectedOrder.status)}
              </div>

              <OrderTracking
                order={selectedOrder}
                formatDate={formatDate}
                formatCurrency={formatCurrency}
              />

              <div className={`${styles.infoBox} space-y-2`}>
                <p className="font-medium">معلومات التوصيل</p>
                <p className={`text-sm ${styles.muted}`}>📍 {selectedOrder.address}</p>
                <p className={`text-sm ${styles.muted}`}>📞 {selectedOrder.phone}</p>
              </div>

              {/* Payment Details Section */}
              <div className={`${styles.goldBox} space-y-2`}>
                <p className="font-medium" style={{ color: "var(--z-gold-ink)" }}>
                  تفاصيل الدفع
                </p>
                <div className="text-sm space-y-1">
                  <p>
                    <span className="opacity-70">طريقة الدفع: </span>
                    {selectedOrder.paymentMethod === "transfer"
                      ? "حوالة صرافة"
                      : "محفظة إلكترونية"}
                  </p>

                  {selectedOrder.paymentDetails &&
                    (() => {
                      try {
                        const details =
                          typeof selectedOrder.paymentDetails === "string"
                            ? JSON.parse(selectedOrder.paymentDetails)
                            : selectedOrder.paymentDetails;

                        return (
                          <div className="pt-1 space-y-2">
                            {details.transferNumber && (
                              <p className="font-bold text-blue-600">
                                رقم الحوالة: {details.transferNumber}
                              </p>
                            )}
                            {details.wallet && (
                              <p className="font-medium">
                                المحفظة:{" "}
                                {details.wallet === "jeib"
                                  ? "جيب"
                                  : details.wallet === "kash"
                                    ? "كاش"
                                    : "جوالي"}
                              </p>
                            )}
                            {typeof details.rejectionReason === "string" &&
                              details.rejectionReason.length > 0 && (
                                <div className={`${styles.dangerBox} mt-2 space-y-1`}>
                                  <p className={`font-bold ${styles.reasonText}`}>
                                    سبب رفض الإثبات: {details.rejectionReason}
                                  </p>
                                  {typeof details.rejectedAt === "string" &&
                                    !Number.isNaN(Date.parse(details.rejectedAt)) && (
                                      <p>
                                        تاريخ الرفض:{" "}
                                        {new Date(details.rejectedAt).toLocaleString("ar")}
                                      </p>
                                    )}
                                </div>
                              )}
                            {details.proofImage && (
                              <Button
                                variant="outline"
                                size="sm"
                                className={`${styles.outlineBtn} w-full mt-1 min-h-11`}
                                onClick={() =>
                                  window.open(
                                    details.proofImage,
                                    "_blank",
                                    "noopener,noreferrer",
                                  )
                                }
                              >
                                <Eye className="h-4 w-4 ml-2" />
                                فتح صورة الإثبات من السحابة
                              </Button>
                            )}
                          </div>
                        );
                      } catch (e) {
                        return null;
                      }
                    })()}
                </div>
              </div>
              {/* مراجعة نص رسالة الطلب — عرض فقط بهوية اللوحة */}
              <div className={`${styles.infoBox} space-y-2`}>
                <p className={`${styles.cardTitle} flex items-center gap-2 text-sm`}>
                  <FileText className="h-4 w-4" /> مراجعة نص رسالة الطلب المرسلة:
                </p>
                <ScrollArea className={styles.whatsapp} dir="rtl">
                  {selectedOrder
                    ? `*طلب جديد من متجر زينة* 🛒\n\n👤 *الاسم:* ${selectedOrder.customer?.name || "غير معروف"}\n📞 *الهاتف:* ${selectedOrder.phone}\n📍 *العنوان:* ${selectedOrder.address}\n💰 *الإجمالي:* ${formatCurrency(selectedOrder.totalAmount)}`
                    : "جاري تحميل بيانات الرسالة..."}
                </ScrollArea>
              </div>

              {/* --- إعادة رفع الإثبات: فقط عند رفض الدفع، وبشرط ألا يكون الطلب منجزاً أو ملغياً --- */}
              {selectedOrder.paymentStatus === "REJECTED" &&
                selectedOrder.status !== "COMPLETED" &&
                selectedOrder.status !== "CANCELLED" && (
                <div className={`${styles.dangerBox} my-2 space-y-3`}>
                  <div className="flex items-center justify-center gap-2 text-[var(--z-danger)] font-bold text-sm">
                    <AlertCircle className="h-5 w-5" />
                    <span>عذراً، تم رفض إثبات الدفع!</span>
                  </div>
                  <p className={`${styles.reasonText} text-center`}>
                    يبدو أن هناك خطأ في صورة الحوالة أو البيانات. أرسلي إثباتاً
                    صحيحاً وسيُعاد الطلب إلى مراجعة الإدارة.
                  </p>
                  <Button
                    className={`${styles.dangerBtn} w-full gap-2`}
                    onClick={() => {
                      setOrderToReupload(selectedOrder);
                      setSelectedOrder(null);
                      setTimeout(() => {
                        setIsReuploadOpen(true);
                      }, 300);
                    }}
                  >
                    <RefreshCw className="h-4 w-4" /> البدء في إعادة رفع الإثبات
                  </Button>
                </div>
              )}
              <div className="space-y-2">
                <p className="font-medium">المنتجات</p>
                {selectedOrder.items.map((item, index) => (
                  <div
                    key={index}
                    className={styles.productRow}
                  >
                    <OptimizedImage
                      src={item.product.mainImage}
                      alt={item.product.nameAr}
                      width={48}
                      height={48}
                      sizes="48px"
                      className="w-12 h-12 rounded object-cover"
                    />
                    <div className="flex-1">
                      <p className="font-medium text-sm">
                        {item.product.nameAr}
                      </p>
                      <p className={`text-xs ${styles.muted}`}>
                        {item.price.toLocaleString("ar-YE")} ر.ي × {item.quantity}
                      </p>
                    </div>
                    <p className={styles.price}>
                      {(item.price * item.quantity).toLocaleString("ar-YE")} ر.ي
                    </p>
                  </div>
                ))}
              </div>

              <Separator />

              <div className={styles.summary}>
                <span>المجموع:</span>
                <span className={styles.price}>
                  {formatCurrency(selectedOrder.totalAmount)}
                </span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* --- إضافة نافذة إعادة رفع إثبات الدفع المستقلة --- */}
      <ReuploadProofDialog
        isOpen={isReuploadOpen}
        onClose={() => {
          setIsReuploadOpen(false);
          setOrderToReupload(null);
        }}
        order={orderToReupload}
        onSuccess={fetchOrders} // سيقوم بتحديث قائمة الطلبات تلقائياً بعد نجاح الرفع
      />
    </div>
  );
}
