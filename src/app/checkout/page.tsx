"use client";

import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Menu,
  ChevronLeft,
  Banknote,
  Wallet,
  Phone,
  User,
  Upload,
  CheckCircle,
  Loader2,
  MessageCircle,
  ArrowRight,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useCart } from "@/contexts/cart-context";
import { OptimizedImage } from "@/components/ui/optimized-image";
import {
  ensureCheckoutIdentity,
  readAnyUser,
} from "@/lib/client-session";
import { uploadImage } from "@/lib/upload";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/hooks/use-toast";
import { AdSlot } from "@/components/store/ad-slot";
import { usePaymentOptions } from "@/components/checkout/use-payment-options";
import { PaymentAccountDetails, PaymentAccountGrid } from "@/components/checkout/payment-account-grid";
import {
  clearCheckoutDraft,
  clearOrderIdempotencyKey,
  getOrderIdempotencyKey,
  loadCheckoutDraft,
  saveCheckoutDraft,
} from "@/lib/checkout-draft";

const WHATSAPP_NUMBER = "967780655615";

interface UserData {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
}

export default function CheckoutPage() {
  const [user, setUser] = useState<UserData | null>(null);
  const [mounted, setMounted] = useState(false);
  const router = useRouter();
  const { state: cartState, clearCart } = useCart();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [paymentMethod, setPaymentMethod] = useState<"transfer" | "wallet" | "cod" | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [transferNumber, setTransferNumber] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [transferReceipt, setTransferReceipt] = useState("");
  const [paymentProof, setPaymentProof] = useState("");
  const [notes, setNotes] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [orderId, setOrderId] = useState("");
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const [draftReady, setDraftReady] = useState(false);

  const paymentOptions = usePaymentOptions();
  const walletAccounts = paymentOptions.accounts.filter(
    account => account.type === "WALLET" || account.type === "BANK",
  );
  const selectedAccount = walletAccounts.find(account => account.id === selectedAccountId);

  useEffect(() => {
    setMounted(true);
    const stored = readAnyUser();
    if (stored) {
      setUser(stored);
      setCustomerName(stored.name || "");
      setPhone(stored.phone || "");
      setAddress(stored.address || "");
      const draft = loadCheckoutDraft(stored.id);
      if (draft) {
        if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (draft.selectedAccountId) setSelectedAccountId(draft.selectedAccountId);
        if (draft.transferNumber) setTransferNumber(draft.transferNumber);
        if (draft.paymentNote) setPaymentNote(draft.paymentNote);
        if (draft.transferReceipt) setTransferReceipt(draft.transferReceipt);
        if (draft.paymentProof) setPaymentProof(draft.paymentProof);
        if (draft.notes) setNotes(draft.notes);
        if (draft.customerName) setCustomerName(draft.customerName);
        if (draft.address) setAddress(draft.address);
        if (draft.phone) setPhone(draft.phone);
        if (draft.governorate) setGovernorate(draft.governorate);
      }
    }
    setDraftReady(true);
  }, []);

  // حفظ المسودة بعد كل تغيير لاستئنافها عند العودة
  useEffect(() => {
    if (!mounted || !draftReady || !user?.id || isSuccess) return;
    saveCheckoutDraft(user.id, {
      paymentMethod,
      selectedAccountId,
      transferNumber,
      paymentNote,
      transferReceipt,
      paymentProof,
      notes,
      customerName,
      address,
      phone,
      governorate,
    });
  }, [
    mounted,
    draftReady,
    isSuccess,
    user?.id,
    paymentMethod,
    selectedAccountId,
    transferNumber,
    paymentNote,
    transferReceipt,
    paymentProof,
    notes,
    customerName,
    address,
    phone,
    governorate,
  ]);

  // Don't render until mounted
  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[var(--gold)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // حماية من انهيار الصفحة إذا كانت حالة السلة غير مكتملة أثناء إعادة التصيير بعد الدفع.
  const items = cartState?.cart?.items || [];
  const itemCount = cartState?.cart?.itemCount || 0;
  const total = cartState?.cart?.total || 0;
  const discount = cartState?.cart?.discount || 0;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const result = await uploadImage(file);
      if (result.success && result.url) {
        setPaymentProof(result.url);
        toast({ title: "تم رفع الصورة", description: "تم الحفظ في السحابة" });
      } else {
        throw new Error(result.error || "فشل رفع الصورة");
      }
    } catch {
      toast({ title: "خطأ", description: "فشل رفع الصورة", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const result = await uploadImage(file, `/Payment_Proofs/User_${user?.id || "Guest"}`);
      if (!result.success || !result.url) {
        throw new Error(result.error || "فشل رفع الصورة");
      }
      setTransferReceipt(result.url);
      toast({ title: "تم رفع سند الحوالة", description: "أُرفق سند التحويل مع الطلب" });
    } catch {
      toast({ title: "خطأ", description: "فشل رفع صورة السند", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmitOrder = async () => {
    if (!customerName || customerName.trim().length < 3) {
      toast({ title: "خطأ", description: "يرجى كتابة الاسم الكامل", variant: "destructive" });
      return;
    }

    if (!phone || !address) {
      toast({ title: "خطأ", description: "يرجى ملء العنوان ورقم الهاتف", variant: "destructive" });
      return;
    }

    if (!paymentMethod) {
      toast({ title: "خطأ", description: "يرجى اختيار طريقة الدفع", variant: "destructive" });
      return;
    }

    if (paymentMethod === "transfer" && !transferNumber) {
      toast({ title: "خطأ", description: "يرجى إدخال رقم الحوالة", variant: "destructive" });
      return;
    }

    if (paymentMethod === "wallet" && !selectedAccountId) {
      toast({ title: "خطأ", description: "يرجى اختيار محفظة أو بنك للتحويل", variant: "destructive" });
      return;
    }
    if (paymentMethod === "wallet" && !paymentProof) {
      toast({ title: "خطأ", description: "يرجى رفع صورة إثبات التحويل", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    try {
      const finalTotal = total;

      // المستخدم المسجّل يُستخدم مباشرة من الجلسة (كوكي HttpOnly).
      let effectiveUserId = user?.id || "";

      if (!effectiveUserId) {
        const identity = await ensureCheckoutIdentity({
          name: customerName,
          phone,
        });
        effectiveUserId = identity.user.id;
        setUser(identity.user);
      }

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerId: effectiveUserId,
          idempotencyKey: getOrderIdempotencyKey(effectiveUserId, items),
          customerName,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            price: item.price,
          })),
          totalAmount: finalTotal,
          address,
          phone,
          governorate,
          notes: notes || undefined,
          paymentMethod,
          paymentAccountId: paymentMethod === "wallet" ? selectedAccountId : undefined,
          paymentDetails:
            paymentMethod === "transfer"
              ? { transferNumber, paymentNote, transferReceipt }
              : paymentMethod === "wallet"
                ? {
                    wallet: selectedAccount?.title || "wallet",
                    proofImage: paymentProof,
                  }
                : {},
        }),
      });

      const data = await response.json();

      if (response.ok && data.order) {
        clearCheckoutDraft(effectiveUserId);
        clearOrderIdempotencyKey(effectiveUserId);
        setDraftReady(false);
        setOrderId(data.order.id);
        setIsSuccess(true);
        clearCart();
        toast({ title: "تم", description: "تم إنشاء الطلب بنجاح" });
      } else {
        throw new Error(data.error || "حدث خطأ");
      }
    } catch (error) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "حدث خطأ أثناء إنشاء الطلب",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const openWhatsApp = () => {
    const productsList = items
      .map((item) => `• ${item.nameAr} (${item.quantity} قطعة)`)
      .join("\n");
    const finalTotal = total;
    const paymentInfo =
      paymentMethod === "transfer"
        ? `رقم الحوالة: ${transferNumber}${paymentNote ? ` — ملاحظة: ${paymentNote}` : ""}`
        : paymentMethod === "cod"
          ? "الدفع عند التسليم — يُحتسب بعد الوصول"
          : `تم الدفع عبر ${selectedAccount?.title || "محفظة/بنك"}`;

    const message = `مرحباً، أنا ${customerName || user?.name || "زائر"}
أريد طلب المنتجات التالية:

${productsList}

رقم الطلب: #${orderId.slice(-8)}
المجموع: ${finalTotal.toLocaleString("en-US")} ر.ي

${paymentInfo}

${notes ? `ملاحظات: ${notes}` : ""}`;

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  const finalTotal = total;

  if (items.length === 0 && !isSuccess) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">السلة فارغة</h1>
          <Link href="/products">
            <Button className="bg-[var(--gold)]">تصفح المنتجات</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="h-10 w-10 text-green-600" />
            </div>
            <h1 className="text-2xl font-bold mb-2">تم إنشاء طلبك بنجاح!</h1>
            <p className="text-gray-500 mb-4">
              رقم الطلب: <span className="font-mono font-bold">#{orderId?.slice(-8) || "—"}</span>
            </p>

            <div className="p-4 bg-gray-50 rounded-lg mb-4 text-right">
              <p className="text-sm font-medium mb-2">المنتجات المطلوبة:</p>
              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.productId} className="flex items-center gap-2">
                    <OptimizedImage src={item.image} alt={item.nameAr} width={40} height={40} sizes="40px" className="w-10 h-10 rounded object-cover" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{item.nameAr}</p>
                      <p className="text-xs text-gray-500">{item.quantity} قطعة</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Button className="w-full bg-green-600 hover:bg-green-700 mb-3" size="lg" onClick={openWhatsApp}>
              <MessageCircle className="h-5 w-5 ml-2" />
              إرسال الطلب للواتساب
            </Button>

            <p className="text-xs text-gray-500">سيتم التواصل معك قريباً لتأكيد الطلب</p>

            <Link href="/">
              <Button variant="outline" className="w-full mt-4">
                العودة للرئيسية
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-[#FFF7F0]/95 backdrop-blur-md border-b sticky top-0 z-50">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden">
                  <Menu className="h-6 w-6" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-80">
                <nav className="flex flex-col gap-4 mt-8">
                  <Link href="/" className="text-lg font-semibold">الرئيسية</Link>
                  <Link href="/products" className="text-lg font-semibold">المنتجات</Link>
                  <Link href="/cart" className="text-lg font-semibold">السلة</Link>
                </nav>
              </SheetContent>
            </Sheet>

            <Link href="/" className="flex items-center gap-2">
              <OptimizedImage
                src="/zeina-logo-header.webp"
                alt="زينة"
                width={600}
                height={200}
                sizes="120px"
                loading="eager"
                className="h-10 w-auto object-contain"
              />
            </Link>

            <Link href="/cart">
              <Button variant="ghost">العودة للسلة</Button>
            </Link>
          </div>
        </div>
      </header>

      <AdSlot slot={1} />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl px-4 pt-6 pb-36 sm:px-6 sm:pt-8 lg:px-8 lg:pb-10">
        <h1 className="text-2xl font-bold mb-5 text-balance sm:text-3xl sm:mb-6">إتمام الشراء</h1>

        <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-3 lg:gap-8">
          {/* Checkout Form */}
          <div className="order-2 min-w-0 space-y-4 sm:space-y-6 lg:order-1 lg:col-span-2">
            {/* Payment Method */}
            <Card>
              <CardContent className="p-4 sm:p-6">
                <h2 className="font-bold text-lg mb-4">طريقة الدفع</h2>

                <div className="space-y-3">
                  <Button
                    variant={paymentMethod === "transfer" ? "default" : "outline"}
                    className={`w-full h-auto py-4 justify-start ${paymentMethod === "transfer" ? "bg-[var(--gold)]" : ""}`}
                    onClick={() => {
                      void paymentOptions.ensureLoaded();
                      setPaymentMethod("transfer");
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <Banknote className="h-6 w-6" />
                      <div className="text-right">
                        <p className="font-bold">حوالة</p>
                        <p className="text-xs opacity-70">تحويل عبر مكاتب الصرافة</p>
                      </div>
                    </div>
                  </Button>

                  <Button
                    variant={paymentMethod === "wallet" ? "default" : "outline"}
                    className={`w-full h-auto py-4 justify-start ${paymentMethod === "wallet" ? "bg-[var(--gold)]" : ""}`}
                    onClick={() => {
                      void paymentOptions.ensureLoaded();
                      setPaymentMethod("wallet");
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <Wallet className="h-6 w-6" />
                      <div className="text-right">
                        <p className="font-bold">محافظ وبنوك</p>
                        <p className="text-xs opacity-70">اختر من الحسابات المضافة</p>
                      </div>
                    </div>
                  </Button>

                  <Button
                    variant={paymentMethod === "cod" ? "default" : "outline"}
                    className={`w-full h-auto py-4 justify-start ${paymentMethod === "cod" ? "bg-[var(--gold)]" : ""}`}
                    onClick={() => setPaymentMethod("cod")}
                  >
                    <div className="flex items-center gap-3">
                      <Truck className="h-6 w-6" />
                      <div className="text-right">
                        <p className="font-bold">الدفع عند التسليم</p>
                        <p className="text-xs opacity-70">يُحتسب المبلغ بعد وصول الطلب</p>
                      </div>
                    </div>
                  </Button>
                </div>

                {/* Transfer Details */}
                {paymentMethod === "transfer" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="p-4 bg-gray-50 rounded-lg space-y-3 mt-4"
                  >
                    <p className="text-sm font-medium text-gray-600">أرسل الحوالة إلى:</p>
                    {paymentOptions.transferInfo?.name || paymentOptions.transferInfo?.phone ? (
                      <div className="space-y-2 text-sm">
                        {paymentOptions.transferInfo?.name ? (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-[var(--gold)]" />
                            <span className="font-bold">{paymentOptions.transferInfo.name}</span>
                          </div>
                        ) : null}
                        {paymentOptions.transferInfo?.phone ? (
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-[var(--gold)]" />
                            <span className="font-bold" dir="ltr">{paymentOptions.transferInfo.phone}</span>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700">
                        بيانات الحوالة غير مضافة بعد من لوحة الإعدادات.
                      </p>
                    )}
                    <div className="pt-2">
                      <Label htmlFor="checkout-transfer-number">رقم الحوالة *</Label>
                      <Input
                        id="checkout-transfer-number"
                        placeholder="أدخل رقم الحوالة"
                        value={transferNumber}
                        onChange={(e) => setTransferNumber(e.target.value)}
                        className="mt-1 min-h-12"
                      />
                    </div>
                    <div>
                      <Label htmlFor="checkout-payment-note">ملاحظة الدفع (اختياري)</Label>
                      <Input
                        id="checkout-payment-note"
                        placeholder="مثال: حوالة من فرع صنعاء"
                        value={paymentNote}
                        maxLength={300}
                        onChange={(e) => setPaymentNote(e.target.value)}
                        className="mt-1 min-h-12"
                      />
                    </div>
                    <div>
                      <Label>صورة سند التحويل (اختياري)</Label>
                      <input
                        type="file"
                        accept="image/*"
                        ref={receiptInputRef}
                        onChange={handleReceiptUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full mt-1"
                        onClick={() => receiptInputRef.current?.click()}
                        disabled={isUploading}
                      >
                        {isUploading ? (
                          <Loader2 className="h-4 w-4 animate-spin ml-2" />
                        ) : (
                          <Upload className="h-4 w-4 ml-2" />
                        )}
                        {transferReceipt ? "تغيير سند الحوالة" : "إرفاق سند الحوالة"}
                      </Button>
                      {transferReceipt && (
                        <div className="mt-2 flex items-center gap-2 text-green-600">
                          <CheckCircle className="h-4 w-4" />
                          <span className="text-sm">تم رفع السند</span>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* Wallet / Bank Details */}
                {paymentMethod === "wallet" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="space-y-3 mt-4"
                  >
                    <p className="text-sm font-medium">اختر المحفظة أو البنك:</p>
                    <PaymentAccountGrid
                      accounts={walletAccounts}
                      selectedId={selectedAccountId}
                      onSelect={setSelectedAccountId}
                    />
                    {paymentOptions.error ? (
                      <p className="text-xs text-rose-600" role="alert">{paymentOptions.error}</p>
                    ) : null}

                    {selectedAccount && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="p-4 bg-gray-50 rounded-lg space-y-3"
                      >
                        <p className="text-sm font-medium text-gray-600">أرسل المبلغ إلى:</p>
                        <PaymentAccountDetails account={selectedAccount} />

                        <div className="pt-2">
                          <Label>صورة إثبات التحويل *</Label>
                          <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef}
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full mt-1"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                          >
                            {isUploading ? (
                              <Loader2 className="h-4 w-4 animate-spin ml-2" />
                            ) : (
                              <Upload className="h-4 w-4 ml-2" />
                            )}
                            {paymentProof ? "تغيير الصورة" : "رفع صورة التحويل"}
                          </Button>
                          {paymentProof && (
                            <div className="mt-2 flex items-center gap-2 text-green-600">
                              <CheckCircle className="h-4 w-4" />
                              <span className="text-sm">تم رفع الصورة</span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </motion.div>
                )}

                {paymentMethod === "cod" && (
                  <div className="mt-4 rounded-lg border border-[var(--gold)]/30 bg-gray-50 p-4 text-sm leading-relaxed text-gray-600">
                    لا تدفعي الآن. سيُحتسب المبلغ ويُسجَّل في النظام فقط بعد تأكيد وصول الطلب إليك.
                  </div>
                )}

                {/* Notes */}
                <div className="mt-4">
                  <Label>ملاحظات (اختياري)</Label>
                  <Input
                    placeholder="أي ملاحظات إضافية..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 min-h-12"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Shipping Details */}
            <Card>
              <CardContent className="p-4 sm:p-6">
                <h2 className="font-bold text-lg mb-4">معلومات التوصيل</h2>

                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <Label>الاسم الكامل *</Label>
                      <Input
                        placeholder="اكتب اسمك الكامل"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="mt-1 min-h-12"
                      />
                    </div>

                    <div className="min-w-0">
                      <Label>رقم الهاتف *</Label>
                      <Input
                        placeholder="+967XXXXXXXXX"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="mt-1 min-h-12"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  <div>
                    <Label>المحافظة</Label>
                    <Input
                      placeholder="صنعاء، عدن، تعز..."
                      value={governorate}
                      onChange={(e) => setGovernorate(e.target.value)}
                      className="mt-1 min-h-12"
                    />
                  </div>

                  <div>
                    <Label>العنوان التفصيلي *</Label>
                    <Input
                      placeholder="المدينة، الحي، الشارع، قرب..."
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-1 min-h-12"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Order Summary */}
          <div className="order-1 min-w-0 lg:order-2">
            <Card className="lg:sticky lg:top-24">
              <CardContent className="p-4 sm:p-6">
                <h2 className="font-bold text-lg mb-4">ملخص الطلب</h2>

                <div className="space-y-3 mb-4">
                  {items.map((item) => (
                    <div key={item.productId} className="flex items-center gap-3">
                      <OptimizedImage
                        src={item.image}
                        alt={item.nameAr}
                        width={48}
                        height={48}
                        sizes="48px"
                        className="w-12 h-12 object-cover rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{item.nameAr}</p>
                        <p className="text-xs tabular-nums text-gray-500">
                          {item.quantity} × {item.price.toLocaleString("en-US")} ر.ي
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t pt-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-500">المنتجات ({itemCount})</span>
                    <span className="tabular-nums">{total.toLocaleString("en-US")} ر.ي</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-green-600">
                      <span>الوفر مقارنة بالسعر الأصلي</span>
                      <span className="tabular-nums">{discount.toLocaleString("en-US")} ر.ي</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-lg pt-2 border-t">
                    <span>المجموع</span>
                    <span className="tabular-nums text-[var(--gold-dark)]">{finalTotal.toLocaleString("en-US")} ر.ي</span>
                  </div>
                </div>

                <Button
                  className="mt-6 hidden min-h-12 w-full bg-[var(--gold)] hover:bg-[var(--gold-dark)] lg:inline-flex"
                  size="lg"
                  onClick={handleSubmitOrder}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      تأكيد الطلب
                      <ArrowRight className="mr-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* شريط تأكيد سفلي للجوال — فوق شريط التنقل العام، ويختفي على الشاشات الكبيرة */}
      <div className="fixed inset-x-0 bottom-[calc(4rem_+_env(safe-area-inset-bottom))] z-40 border-t border-[var(--z-border)] bg-[var(--z-surface)]/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] leading-tight text-gray-500">المجموع</p>
            <p className="truncate font-bold tabular-nums">{finalTotal.toLocaleString("en-US")} ر.ي</p>
          </div>
          <Button
            className="min-h-12 flex-1 bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
            size="lg"
            onClick={handleSubmitOrder}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                تأكيد الطلب
                <ArrowRight className="mr-2 h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
