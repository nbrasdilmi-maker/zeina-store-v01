"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CheckCircle,
  DollarSign,
  ExternalLink,
  MapPin,
  Package,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  UserCog,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import { fetchWithAuth } from "@/lib/api-client";
import { useOrderAssignment } from "@/hooks/use-order-assignment";
import styles from "./order-detail-pro.module.css";

interface OrderDetailProProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  order: any | null;
  getStatusBadge: (status: string) => ReactNode;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
  onRefresh: () => void;
  onUpdateStatus: (orderId: string, status: string) => void;
  onRejectPaymentProof: (orderId: string, reason: string) => Promise<boolean>;
}

function parseDetails(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === "object") return value as Record<string, any>;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function OrderDetailPro({
  isOpen,
  onOpenChange,
  order,
  getStatusBadge,
  formatCurrency,
  formatDate,
  onRefresh,
  onRejectPaymentProof,
}: OrderDetailProProps) {
  const toast = useLuxuryToast();
  const { agents, captains, busy, assignAgent, assignCaptain, reload } =
    useOrderAssignment(isOpen && !!order);
  const [agentId, setAgentId] = useState("");
  const [captainId, setCaptainId] = useState("");
  const [feeMode, setFeeMode] = useState<"paid" | "collect">("paid");
  const [feeAmount, setFeeAmount] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAgentId("");
    setCaptainId("");
    setFeeMode("paid");
    setFeeAmount("");
    setRejectionReason("");
    setConfirming(false);
    setError(null);
  }, [order?.id]);

  const details = useMemo(() => parseDetails(order?.paymentDetails), [order?.paymentDetails]);
  const productsValue =
    order?.items?.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0) || 0;
  const deliveryFee = (order?.totalAmount || 0) - productsValue;

  if (!order) return null;

  const steps = [
    { label: "جديد", done: true, time: formatDate(order.createdAt) },
    {
      label: "قيد التجهيز",
      done: Boolean(order.preparedAt) || ["PROCESSING", "SHIPPED", "DELIVERED", "COMPLETED"].includes(order.status),
      time: order.preparedAt ? formatDate(order.preparedAt) : "—",
    },
    {
      label: "مع الكابتن",
      done: Boolean(order.deliveryAgentId || order.deliveryAssignedAt),
      time: order.deliveryAssignedAt ? formatDate(order.deliveryAssignedAt) : "—",
    },
    {
      label: "تم التسليم",
      done: order.deliveryStatus === "DELIVERED" || order.status === "DELIVERED",
      time: order.deliveredAt ? formatDate(order.deliveredAt) : "—",
    },
  ];

  const handleAssignAgent = async () => {
    if (!agentId) return;
    setError(null);
    try {
      await assignAgent(order.id, agentId);
      toast.success("تم الإسناد", "أُرسل الطلب للمساعد. الحالة ستبقى جديدة حتى يستلمه.");
      await reload();
      onRefresh();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر الإسناد");
    }
  };

  const handleAssignCaptain = async () => {
    if (!captainId) return;
    const amount = feeMode === "collect" ? Number(feeAmount) : 0;
    if (feeMode === "collect" && (!Number.isFinite(amount) || amount <= 0)) {
      setError("أدخل مبلغ رسوم التوصيل المطلوب تحصيله.");
      return;
    }
    setError(null);
    try {
      await assignCaptain(order.id, captainId, feeMode === "paid", amount);
      toast.success("تم الإرسال", "أُرسل الطلب إلى الكابتن المحدد.");
      await reload();
      onRefresh();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر الإرسال للكابتن");
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) return;
    setRejecting(true);
    try {
      const ok = await onRejectPaymentProof(order.id, rejectionReason.trim());
      if (ok) {
        setRejectionReason("");
        onOpenChange(false);
      }
    } finally {
      setRejecting(false);
    }
  };

  const handleConfirmPayment = async () => {
    setConfirming(true);
    setError(null);
    try {
      const response = await fetchWithAuth("/api/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, paymentStatus: "CONFIRMED" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر تأكيد الدفع");
      toast.success("تم تأكيد الدفع", "تم تحديث حالة الطلب وإشعار العميل.");
      onRefresh();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تأكيد الدفع");
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className={styles.dialog}>
        <DialogHeader className={styles.head}>
          <DialogTitle className={styles.title}>
            تفاصيل الطلب #{String(order.id).slice(-8)}
            <span className={styles.id}>{getStatusBadge(order.status)}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">عرض تفاصيل الطلب وتتبعه</DialogDescription>
        </DialogHeader>

        <div className={styles.body}>
          <Tabs defaultValue="overview" className={styles.tabs}>
            <TabsList className={styles.tabsList}>
              <TabsTrigger value="overview" className={styles.tabTrigger}>نظرة</TabsTrigger>
              <TabsTrigger value="products" className={styles.tabTrigger}>منتجات</TabsTrigger>
              <TabsTrigger value="payment" className={styles.tabTrigger}>الدفع</TabsTrigger>
              <TabsTrigger value="assign" className={styles.tabTrigger}>إسناد</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className={styles.tabContent}>
              <section className={styles.section}>
                <header className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}><Truck className="h-4 w-4" /> تتبع الطلب</h3>
                  <span className={styles.hint}>مراحل التنفيذ</span>
                </header>
                <div className={styles.sectionBody}>
                  <div className={styles.timeline}>
                    {steps.map((step) => (
                      <span key={step.label} className={`${styles.step} ${step.done ? styles.stepDone : ""}`}>
                        {step.label}
                        <span className={styles.stepTime}>{step.time}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              <section className={styles.section}>
                <header className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}><Users className="h-4 w-4" /> بيانات العميل والمستلم</h3>
                </header>
                <div className={styles.sectionBody}>
                  <div className={styles.grid2}>
                    <div className={styles.kv}><span className={styles.label}>الحساب</span><strong>{order.customer?.name}</strong></div>
                    <div className={styles.kv}><span className={styles.label}>الهاتف</span><strong className={styles.mono}>{order.customer?.phone}</strong></div>
                    <div className={styles.kv}><span className={styles.label}>المستلم</span><strong>{details.customerName || order.customer?.name}</strong></div>
                    <div className={styles.kv}><span className={styles.label}>المحافظة</span><strong>{order.governorate || "غير محدد"}</strong></div>
                  </div>
                  <p className={`${styles.hint} mt-3`}><MapPin className="ml-1 inline h-4 w-4" />{order.address || order.customer?.address}</p>
                  {details.locationLink ? (
                    <Button variant="outline" className="mt-2 w-full gap-2" onClick={() => window.open(details.locationLink, "_blank", "noopener,noreferrer")}>
                      <ExternalLink className="h-4 w-4" /> فتح الموقع في الخرائط
                    </Button>
                  ) : (
                    <p className={`${styles.hint} mt-2`}>لم يتم مشاركة الموقع.</p>
                  )}
                  <div className={`${styles.note} mt-3`}>
                    {order.notes || "لا توجد ملاحظات خاصة بهذا الطلب"}
                  </div>
                  <p className={`${styles.hint} mt-2`}>رقم الطلب المرجعي: {order.id}</p>
                </div>
              </section>
            </TabsContent>

            <TabsContent value="products" className={styles.tabContent}>
              <section className={styles.section}>
                <header className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}><ShoppingBag className="h-4 w-4" /> المنتجات المطلوبة</h3>
                  <span className={styles.hint}>{order.items?.length || 0} أصناف</span>
                </header>
                <div className={styles.sectionBody}>
                  <div className={styles.items}>
                    {order.items?.map((item: any, index: number) => (
                      <div key={index} className={styles.item}>
                        <div className={styles.itemThumb}>
                          <OptimizedImage src={item.product?.mainImage || ""} alt={item.product?.nameAr || "منتج"} width={72} height={72} sizes="72px" className="h-18 w-18 rounded-lg object-cover" />
                          <span className={styles.qtyBadge}>{item.quantity}</span>
                        </div>
                        <div className={styles.itemMain}>
                          <p className="font-bold text-sm">{item.product?.nameAr}</p>
                          <p className={styles.hint}><Tag className="ml-1 inline h-3 w-3" />SKU: {item.product?.sku || "—"}</p>
                          <p className={styles.hint}><Store className="ml-1 inline h-3 w-3" />{item.product?.merchant?.storeName || item.product?.agent?.name || "الإدارة"}</p>
                          <p className={styles.hint}>السعر: {formatCurrency(item.price)} × {item.quantity} = {formatCurrency(item.price * item.quantity)}</p>
                          {item.color && <Badge className={styles.badge}>اللون: {item.color}</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className={styles.totalRow}><span>قيمة المنتجات</span><span className={styles.bigTotal}>{formatCurrency(productsValue)}</span></div>
                  <div className={styles.totalRow}><span>رسوم التوصيل</span><span className={styles.bigTotal}>{formatCurrency(deliveryFee)}</span></div>
                  <div className={styles.totalRow}><span>الإجمالي</span><span className={styles.bigTotal}>{formatCurrency(order.totalAmount)}</span></div>
                </div>
              </section>
            </TabsContent>

            <TabsContent value="payment" className={styles.tabContent}>
              <section className={styles.section}>
                <header className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}><DollarSign className="h-4 w-4" /> الدفع والتحقق</h3>
                </header>
                <div className={styles.sectionBody}>
                  <div className={styles.grid2}>
                    <div className={styles.kv}><span className={styles.label}>الطريقة</span><strong>{order.paymentMethod === "transfer" ? "حوالة صرافة" : details.wallet || "محفظة"}</strong></div>
                    <div className={styles.kv}><span className={styles.label}>حالة الدفع</span><strong>{order.paymentStatus}</strong></div>
                    {details.transferNumber && <div className={styles.kv}><span className={styles.label}>رقم الحوالة</span><strong className={styles.mono}>{details.transferNumber}</strong></div>}
                  </div>
                  {details.proofImage && (
                    <OptimizedImage
                      src={details.proofImage}
                      alt="إثبات الدفع"
                      width={800}
                      height={400}
                      sizes="(max-width:767px) 90vw, 480px"
                      className={styles.proof}
                      onClick={() => window.open(details.proofImage, "_blank", "noopener,noreferrer")}
                    />
                  )}
                  {order.paymentStatus === "PENDING" && order.status !== "CANCELLED" && order.status !== "COMPLETED" && (
                    <Button
                      className={`${styles.confirmBtn} mt-3 w-full gap-2`}
                      disabled={confirming}
                      onClick={handleConfirmPayment}
                    >
                      <CheckCircle className="h-4 w-4" aria-hidden="true" />
                      {confirming ? "جارٍ التأكيد…" : "تأكيد الدفع"}
                    </Button>
                  )}

                  {order.paymentStatus === "PENDING" && order.status !== "CANCELLED" && order.status !== "COMPLETED" && (
                    <div className="mt-3 space-y-2 rounded-xl border border-[var(--z-danger)] bg-[var(--z-danger-soft)] p-3">
                      <p className={styles.error}>رفض إثبات الدفع دون إلغاء الطلب</p>
                      <Input value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} placeholder="سبب الرفض" />
                      <Button variant="destructive" className="w-full" disabled={rejecting || !rejectionReason.trim()} onClick={handleReject}>
                        {rejecting ? "جارٍ الرفض…" : "رفض الإثبات"}
                      </Button>
                    </div>
                  )}
                </div>
              </section>
            </TabsContent>

            <TabsContent value="assign" className={styles.tabContent}>
              <section className={styles.section}>
                <header className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}><UserCog className="h-4 w-4" /> الإسناد والتجهيز</h3>
                  <span className={styles.hint}>للأدمن أو المصرح له</span>
                </header>
                <div className={styles.sectionBody}>
                  <div className={styles.actions}>
                    <div className={styles.control}>
                      <label className={styles.label}>إسناد إلى مساعد</label>
                      <Select value={agentId || "none"} onValueChange={(value) => setAgentId(value === "none" ? "" : value)}>
                        <SelectTrigger className={styles.select}><SelectValue placeholder="اختر مساعداً" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">اختر مساعداً</SelectItem>
                          {agents.map((agent) => (
                            <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button className={styles.saveBtn} disabled={!agentId || busy} onClick={handleAssignAgent}>إرسال للمساعد</Button>
                    </div>

                    <div className={styles.control}>
                      <label className={styles.label}>إرسال إلى كابتن التوصيل</label>
                      <Select value={captainId || "none"} onValueChange={(value) => setCaptainId(value === "none" ? "" : value)}>
                        <SelectTrigger className={styles.select}><SelectValue placeholder="اختر كابتن" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">اختر كابتن</SelectItem>
                          {captains.map((captain) => (
                            <SelectItem key={captain.id} value={captain.id}>{captain.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className={styles.segmented} role="group" aria-label="حالة رسوم التوصيل">
                        <button type="button" className={styles.segment} aria-pressed={feeMode === "paid"} onClick={() => setFeeMode("paid")}>الرسوم مدفوعة</button>
                        <button type="button" className={styles.segment} aria-pressed={feeMode === "collect"} onClick={() => setFeeMode("collect")}>الكابتن يحصّل</button>
                      </div>
                      {feeMode === "collect" && (
                        <Input className={styles.input} inputMode="numeric" placeholder="مبلغ رسوم التوصيل" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
                      )}
                      <Button className={styles.saveBtn} disabled={!captainId || busy} onClick={handleAssignCaptain}>إرسال للكابتن</Button>
                    </div>
                  </div>
                  {error && <p className={styles.error}>{error}</p>}
                </div>
              </section>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}
