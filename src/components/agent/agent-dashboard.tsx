/**
 * Agent Dashboard (المندوبة)
 * Allows agents to manage products, view orders, and chat with customers
 */

"use client";

import { useState, useEffect } from "react";
import { fetchWithAuth, hasPermission } from "@/lib/api-client";
import { roleLabel } from "@/lib/role-labels";
import { motion } from "framer-motion";
import { NotificationBell } from "../layout/notification-bell";
import { ThemeToggle } from "@/components/admin/admin-theme-toggle";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import {
  ShoppingBag,
  Package,
  MessageSquare,
  LogOut,
  ChevronLeft,
  Bell,
  RefreshCw,
  Plus,
  Edit,
  Trash2,
  Star,
  Eye,
  CheckCircle,
  Clock,
  Image as ImageIcon,
  Save,
  Upload,
  Phone,
  User,
  MapPin,
  ArrowUpRight,
  DollarSign,
  Home,
  Store,
  Calculator,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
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
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { uploadImage } from "@/lib/upload";
import { ProductFormDialog } from "@/components/shared/product-form-dialog";
import panelStyles from "../customer/customer-dashboard.module.css";
import {
  AgentOrderSubTabs,
  AgentStatsCards,
  AgentStoreOrdersMobileCards,
} from "./agent-professional";
import professionalStyles from "./agent-professional.module.css";
import { AgentDashboardHeader } from "./agent-shell";
import { AgentMyOrders, type AgentOrderDTO } from "./agent-my-orders";

// WhatsApp number
const WHATSAPP_NUMBER = "967780655615";

interface AgentDashboardProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  onLogout: () => void;
  onViewStore?: () => void;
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
  isActive: boolean;
  isFeatured: boolean;
  categoryId?: string;
  category?: { nameAr: string };
  createdAt: string;
}

interface Category {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
}

interface Order {
  id: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  address: string;
  phone: string;
  governorate: string;
  paymentMethod: string;
  paymentDetails: any;
  customer: {
    id: string;
    name: string;
    phone: string;
    email: string;
  };
  items: Array<{
    product: { nameAr: string; mainImage?: string };
    quantity: number;
    price: number;
    color?: string;
  }>;
}

// AUD-1A-02: الحقول المقيّدة التي يعيدها GET /api/orders/queue فقط.
// لا بيانات عميلة ولا هاتف ولا مبالغ ولا paymentDetails.
interface QueueOrder {
  id: string;
  status: string;
  createdAt: string;
  governorate: string | null;
  items: Array<{
    quantity: number;
    product: { nameAr: string } | null;
  }>;
}

export function AgentDashboard({
  user,
  onLogout,
  onViewStore,
}: AgentDashboardProps) {
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState("products");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<AgentOrderDTO[]>([]);
  const [completedOrders, setCompletedOrders] = useState<AgentOrderDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // --- متغيرات جديدة لطلبيات المتجر (الخطوة الأولى) ---
  const [storeOrders, setStoreOrders] = useState<QueueOrder[]>([]); // طابور الطلبات المتاحة (AUD-1A-02)
  const [orderSubTab, setOrderSubTab] = useState("my-orders"); // للتبديل بين "طلبياتي" و "طلبيات المتجر"
  const [isOrderDialogOpen, setIsOrderDialogOpen] = useState(false);

  // Product dialog state
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Delivery Fees state (نافذة رسوم التوصيل)
  const [isDeliveryDialogOpen, setIsDeliveryDialogOpen] = useState(false);
  const [governorates, setGovernorates] = useState<any[]>([]);
  const [isLoadingDelivery, setIsLoadingDelivery] = useState(false);
  
  // دالة فتح نافذة التوصيل وجلب البيانات
  const openDeliveryDialog = async () => {
    setIsDeliveryDialogOpen(true);
    if (governorates.length > 0) return;

    setIsLoadingDelivery(true);
    try {
      const response = await fetch("/api/governorates");
      const data = await response.json();
      if (data.success) {
        setGovernorates(data.governorates || []);
      }
    } catch (error) {
      console.error("Fetch delivery fees error:", error);
    } finally {
      setIsLoadingDelivery(false);
    }
  };

  // Stats
  const [stats, setStats] = useState({
    products: 0,
    orders: 0,
    revenue: 0,
  });

  useEffect(() => {
    fetchData();
  }, []);
  // ⚡ التحديث اللحظي للمندوبة: تحديث الطلبات والمنتجات فور وصول إشعار
  useEffect(() => {
    if (!user?.id) return;

    const unsubscribe = subscribeToChannel(
      CHANNELS.user(user.id),
      "user:notification",
      () => {
        // تحديث كل بيانات المندوبة صامتاً في الخلفية
        fetchData();
      },
    );

    return unsubscribe;
  }, [user?.id]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // Fetch agent's products
      let agentProductsList: Product[] = []; // أضفنا هذا المتغير
      const productsRes = await fetch(`/api/products?agentId=${user.id}`);
      if (productsRes.ok) {
        const data = await productsRes.json();
        agentProductsList = data.products || []; // حفظناها هنا
        setProducts(agentProductsList);
        setStats((prev) => ({ ...prev, products: agentProductsList.length }));
      }

      // Fetch categories
      const categoriesRes = await fetch("/api/categories");
      if (categoriesRes.ok) {
        const data = await categoriesRes.json();
        setCategories(data.categories || []);
      }

      // AUD-1A-02: طابور الطلبات المتاحة — حقول مقيّدة من الخادم فقط.
      const queueRes = await fetchWithAuth("/api/orders/queue");
      if (queueRes.ok) {
        const data = await queueRes.json();
        setStoreOrders(data.orders || []);
      }

      // DTO آمن من الخادم: بيانات تشغيلية فقط + إيراد مجمّع.
      const ordersRes = await fetchWithAuth("/api/agent/orders");
      if (ordersRes.ok) {
        const data = await ordersRes.json();
        const myOrders: AgentOrderDTO[] = Array.isArray(data.orders) ? data.orders : [];
        setOrders(myOrders.filter((order) => order.status !== "COMPLETED" && order.status !== "CANCELLED"));
        setCompletedOrders(myOrders.filter((order) => order.status === "COMPLETED"));
        setStats((prev) => ({
          ...prev,
          orders: myOrders.filter((order) => order.status !== "COMPLETED").length,
          revenue: Number(data.revenue) || 0,
        }));
      }
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const openNewProduct = () => {
    setSelectedProduct(null);
    setIsProductDialogOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setSelectedProduct(product);
    setIsProductDialogOpen(true);
  };

  const handleSaveProduct = async (productData: any) => {
    setIsSaving(true);
    try {
      const url = "/api/products";
      const method = selectedProduct ? "PUT" : "POST";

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
        fetchData(); // تحديث البيانات بعد الحفظ
      } else {
        toast.error("خطأ");
      }
    } catch (error) {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const confirmed = await confirm({
      title: "تأكيد حذف المنتج",
      description: "سيتم حذف هذا المنتج من المتجر نهائياً.",
      confirmText: "حذف المنتج",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      const response = await fetchWithAuth(`/api/products?productId=${productId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        toast.success("تم", "تم حذف المنتج");
        fetchData();
      }
    } catch (error) {
      toast.error("خطأ", "حدث خطأ أثناء الحذف");
    }
  };

  const formatCurrency = (amount: number) => {
    return `${amount.toLocaleString("ar-YE")} ر.ي`;
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; className: string }> = {
      PENDING: { label: "قيد الانتظار", className: "bg-yellow-500" },
      PROCESSING: { label: "قيد التجهيز", className: "bg-blue-500" },
      SHIPPED: { label: "تم الشحن", className: "bg-purple-500" },
      DELIVERED: { label: "تم التسليم", className: "bg-green-500" },
      COMPLETED: { label: "منجز", className: "bg-emerald-500" },
      CANCELLED: { label: "ملغي", className: "bg-red-500" },
    };
    const s = statusMap[status] || { label: status, className: "bg-gray-500" };
    return <Badge className={s.className}>{s.label}</Badge>;
  };

  // Update order status
  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    try {
      // AUD-1A-01: PUT /api/orders requires the session identity.
      const response = await fetchWithAuth("/api/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status }),
      });
      if (response.ok) {
        toast.success("تم", "تم تحديث حالة الطلب");
        fetchData();
      }
    } catch (error) {
      toast.error("خطأ", "حدث خطأ");
    }
  };

  // --- دالة استلام طلب من المتجر ليكون بعهدتي ---
  const handleClaimOrder = async (orderId: string) => {
    const confirmed = await confirm({
      title: "تأكيد استلام الطلب",
      description:
        "سيصبح الطلب في عهدتك وسينتقل إلى مرحلة التجهيز، وسيظهر اسم العميل وبياناته لك.",
      confirmText: "استلام وتجهيز",
    });
    if (!confirmed) return;
    try {
      // AUD-1A-02: الهوية تُشتق من الجلسة خادمياً، ولا يُرسل agentId من العميل.
      const response = await fetchWithAuth("/api/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          status: "PROCESSING",
        }),
      });
      if (response.ok) {
        toast.success("تم", "تم استلام الطلب وتحويله إلى عهدتك بنجاح 📦");
        fetchData(); // تحديث الواجهة فوراً
      } else if (response.status === 409) {
        toast.error("الطلب محجوز", "سبقك مساعد آخر إلى استلام هذا الطلب");
        fetchData();
      } else {
        toast.error("خطأ", "تعذّر استلام الطلب، حاولي مرة أخرى");
      }
    } catch (error) {
      toast.error("خطأ", "حدث خطأ في الاتصال");
    }
  };

  // Open WhatsApp
  const openWhatsApp = (phone: string, message?: string) => {
    const cleanPhone = phone.replace(/\D/g, "");
    const url = message
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/${cleanPhone}`;
    window.open(url, "_blank");
  };

  // Format date
  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString("ar-YE");

  return (
    <div className={`${panelStyles.panel} zpanel`} data-zpanel="">
      <AgentDashboardHeader
        userId={user.id}
        userName={user.name}
        onViewStore={onViewStore}
        onOpenDeliveryDialog={openDeliveryDialog}
        onLogout={onLogout}
      />

      <div className={panelStyles.content}>
        <AgentStatsCards
          stats={stats}
          formatCurrency={formatCurrency}
          onSelect={setActiveTab}
        />
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className={panelStyles.tabsList}>
            <TabsTrigger value="products" className={`${panelStyles.tabTrigger} gap-2`}>
              <ShoppingBag className="h-4 w-4" />
              منتجاتي ({products.length})
            </TabsTrigger>
            <TabsTrigger value="orders" className={`${panelStyles.tabTrigger} gap-2`}>
              <Package className="h-4 w-4" />
              الطلبات
            </TabsTrigger>
          </TabsList>

          {/* Products Tab */}
          <TabsContent value="products">
            <Card className="border-0 shadow-lg">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>منتجاتي ({products.length})</CardTitle>
                <div className="flex gap-2">
                  <Button onClick={fetchData} variant="outline" size="sm">
                    <RefreshCw className="h-4 w-4 ml-2" />
                    تحديث
                  </Button>
                  <Button
                    onClick={openNewProduct}
                    className="bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                  >
                    <Plus className="h-4 w-4 ml-2" />
                    إضافة منتج
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center h-40">
                    <RefreshCw className="h-8 w-8 animate-spin text-[var(--gold)]" />
                  </div>
                ) : products.length === 0 ? (
                  <div className="text-center py-12">
                    <ShoppingBag className="h-16 w-16 mx-auto text-gray-300 mb-4" />
                    <p className="text-[var(--muted-foreground)] mb-4">
                      لا توجد منتجات حالياً
                    </p>
                    <Button
                      onClick={openNewProduct}
                      className="bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                    >
                      <Plus className="h-4 w-4 ml-2" />
                      إضافة منتج جديد
                    </Button>
                  </div>
                ) : (
                  <ScrollArea className="h-[500px]">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {products.map((product) => (
                        <motion.div
                          key={product.id}
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-white rounded-lg shadow-md overflow-hidden border"
                        >
                          <div className="relative aspect-square">
                            <OptimizedImage
                              src={product.mainImage}
                              alt={product.nameAr}
                              fill
                              sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                              className="object-cover"
                            />
                            <div className="absolute top-2 right-2 flex flex-col gap-1">
                              {product.isFeatured && (
                                <Badge className="bg-[var(--gold)]">
                                  <Star className="h-3 w-3 ml-1" />
                                  مميز
                                </Badge>
                              )}
                              {!product.isActive && (
                                <Badge className="bg-gray-500">غير نشط</Badge>
                              )}
                            </div>
                          </div>
                          <div className="p-4">
                            <h3 className="font-semibold line-clamp-1">
                              {product.nameAr}
                            </h3>
                            <p className="text-sm text-gray-500">
                              {product.category?.nameAr || "بدون تصنيف"}
                            </p>
                            <div className="flex items-center justify-between mt-2">
                              <span className="font-bold text-[var(--gold-dark)]">
                                {formatCurrency(product.price)}
                              </span>
                              <Badge variant="outline">
                                المخزون: {product.stock}
                              </Badge>
                            </div>
                            <div className="flex gap-2 mt-3">
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1"
                                onClick={() => openEditProduct(product)}
                              >
                                <Edit className="h-4 w-4 ml-1" />
                                تعديل
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDeleteProduct(product.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Orders Tab */}
          <TabsContent value="orders">
            {/* <div className="space-y-6"> */}

            <AgentOrderSubTabs
              active={orderSubTab}
              storeCount={storeOrders.length}
              onChange={setOrderSubTab}
            />

            {/* --- 2. عرض طلبات المتجر (ستكون مخفية حتى يضغط المندوب على الزر) --- */}
            <div
              className={orderSubTab === "store-orders" ? "block" : "hidden"}
            >
              <div className="md:hidden">
                <AgentStoreOrdersMobileCards
                  orders={storeOrders}
                  onClaim={handleClaimOrder}
                  busyId={null}
                />
              </div>
              <Card className={`${professionalStyles.hideTableOnMobile} border-0 shadow-lg mt-4 overflow-hidden`}>
                <CardHeader className="bg-blue-50/50 pb-4 border-b">
                  <CardTitle className="text-blue-900 flex items-center gap-2 text-lg">
                    <Store className="h-5 w-5 text-blue-600" />
                    طلبات المتجر المتاحة للمساعدة ({storeOrders.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="w-full bg-white">
                    <div className="max-h-[500px] overflow-y-auto overflow-x-auto custom-scrollbar">
                      <Table className="min-w-[720px]">
                        <TableHeader className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                          <TableRow>
                            <TableHead className="w-[110px]">
                              رقم الطلب
                            </TableHead>
                            <TableHead className="w-[300px]">
                              المنتجات
                            </TableHead>
                            <TableHead className="w-[120px]">
                              المحافظة
                            </TableHead>
                            <TableHead className="w-[120px]">الحالة</TableHead>
                            <TableHead className="text-left w-[140px]">
                              إجراءات
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {storeOrders.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={5}
                                className="h-32 text-center text-gray-500"
                              >
                                <Package className="h-8 w-8 mx-auto text-gray-300 mb-2" />
                                لا توجد طلبات إضافية في المتجر حالياً.
                              </TableCell>
                            </TableRow>
                          ) : (
                            storeOrders.map((order) => (
                              <TableRow
                                key={order.id}
                                className="hover:bg-blue-50/30 transition-colors"
                              >
                                <TableCell className="font-mono text-[11px] font-bold text-gray-600">
                                  #{order.id.slice(-6)}
                                </TableCell>
                                <TableCell>
                                  <div className="flex flex-col gap-1 max-w-[280px]">
                                    {order.items?.map(
                                      (item, i) => (
                                        <div
                                          key={i}
                                          className="bg-gray-50 px-2 py-1 rounded border border-gray-100 text-xs flex justify-between items-center"
                                        >
                                          <span className="font-bold text-gray-800 truncate pr-2">
                                            {item.product?.nameAr ||
                                              "منتج محذوف"}
                                          </span>
                                          <Badge className="bg-gray-200 text-gray-700 hover:bg-gray-300 px-1 py-0 text-[10px]">
                                            x{item.quantity}
                                          </Badge>
                                        </div>
                                      ),
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell className="text-sm text-gray-600">
                                  {order.governorate || "-"}
                                </TableCell>
                                <TableCell>
                                  {getStatusBadge(order.status)}
                                </TableCell>
                                <TableCell className="text-left">
                                  <div className="flex items-center gap-2">
                                    {/* زر الأكشن الأساسي: استلام أو حالة التجهيز */}
                                    {order.status === "PENDING" ? (
                                      <Button
                                        size="sm"
                                        className="bg-green-600 hover:bg-green-700 text-white font-bold shadow-md flex-1"
                                        onClick={() =>
                                          handleClaimOrder(order.id)
                                        }
                                      >
                                        <CheckCircle className="h-4 w-4 ml-1" />{" "}
                                        استلام
                                      </Button>
                                    ) : (
                                      <Badge
                                        variant="outline"
                                        className="bg-orange-50 text-orange-700 border-orange-200 flex-1 justify-center h-9"
                                      >
                                        قيد التجهيز
                                      </Badge>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* --- 3. عرض طلبياتي — DTO تشغيلي بلا قيم مالية --- */}
            <div className={`${orderSubTab === "my-orders" ? "block" : "hidden"}`}>
              <AgentMyOrders
                orders={orders}
                onRefresh={fetchData}
                onContact={(phone, name, orderId) =>
                  openWhatsApp(
                    phone,
                    `مرحباً ${name}، بخصوص طلبك #${orderId.slice(-8)}`,
                  )
                }
              />
            </div>

            {/* old my-orders UI removed */}
          </TabsContent>

          {/* Messages Tab (Inbox) */}
          <TabsContent value="messages">
            {/* استدعاء صندوق الوارد الخاص بالمندوب وتمرير الـ ID الخاص به */}
            
          </TabsContent>
        </Tabs>
      </div>

      {/* Product Form Dialog (النافذة الجديدة المستقلة) */}
      <ProductFormDialog
        isOpen={isProductDialogOpen}
        onClose={() => {
          setIsProductDialogOpen(false);
          setSelectedProduct(null);
        }}
        categories={categories}
        selectedProduct={selectedProduct}
        userId={user.id}
        isSaving={isSaving}
        onSave={handleSaveProduct}
      />

      {/* Chat Widget */}
      

      {/* Delivery Fees Dialog (نافذة رسوم التوصيل للمندوبة) */}
      <Dialog
        open={isDeliveryDialogOpen}
        onOpenChange={setIsDeliveryDialogOpen}
      >
        <DialogContent className="max-w-md max-h-[85vh] overflow-hidden flex flex-col rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-purple-700 font-bold text-xl">
              <MapPin className="h-6 w-6" />
              دليل رسوم التوصيل
            </DialogTitle>
            {/* تم استبدال وسم الـ p بوسم DialogDescription لحل مشكلة التحذير */}
            <DialogDescription className="text-sm text-[var(--muted-foreground)]">
              تسعيرة الشحن المعتمدة لكل محافظة لتوضيحها لعملائك.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar mt-2 pb-2">
            {isLoadingDelivery ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-purple-500">
                <RefreshCw className="h-8 w-8 animate-spin" />
                <p className="text-sm font-medium">جاري تحميل التسعيرة...</p>
              </div>
            ) : governorates.length === 0 ? (
              <div className="text-center py-10 text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                <MapPin className="h-12 w-12 mx-auto mb-3 opacity-20" />
                <p>لم تقم الإدارة بتحديد رسوم التوصيل بعد.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {governorates.map((gov, index) => (
                  <div
                    key={gov.id || index}
                    className="flex items-center justify-between p-3.5 bg-white border border-gray-100 rounded-xl shadow-sm hover:border-purple-300 hover:shadow-md transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-lg border border-purple-100">
                        {gov.nameAr.charAt(0)}
                      </div>
                      <span className="font-bold text-gray-800">
                        {gov.nameAr}
                      </span>
                    </div>
                    <div className="bg-green-50 px-4 py-2 rounded-lg border border-green-100">
                      <span className="font-bold text-green-700 text-sm">
                        {gov.deliveryFee === 0
                          ? "توصيل مجاني"
                          : `${gov.deliveryFee.toLocaleString("ar-YE")} ر.ي`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="pt-4 border-t mt-auto">
            <Button
              className="w-full bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl"
              onClick={() => setIsDeliveryDialogOpen(false)}
            >
              إغلاق
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
