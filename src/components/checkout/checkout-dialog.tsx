/**
 * Checkout Dialog with Payment Options
 * Supports: Bank transfers, Mobile wallets (Jeib, Kash, Jawali)
 */

"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
import {
    Banknote,
    Wallet,
    Phone,
    User,
    Upload,
    CheckCircle,
    Loader2,
    MessageCircle,
    ArrowRight,
    X,
    MapPin,
    Truck,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { uploadImage } from "@/lib/upload";
import {
    ensureCheckoutIdentity,
    type AuthUser,
} from "@/lib/client-session";
import { usePaymentOptions } from "./use-payment-options";
import { PaymentAccountDetails, PaymentAccountGrid } from "./payment-account-grid";
import {
  clearCheckoutDraft,
  clearOrderIdempotencyKey,
  getOrderIdempotencyKey,
  loadCheckoutDraft,
  loadCheckoutProfile,
  saveCheckoutDraft,
  saveCheckoutProfile,
} from "@/lib/checkout-draft";

const WHATSAPP_NUMBER = "967780655615";

interface CheckoutDialogProps {
    isOpen: boolean;
    onClose: () => void;
    items: Array<{
        id?: string;
        productId: string;
        name: string;
        nameAr: string;
        price: number;
        quantity: number;
        image: string;
        color?: string | null;
    }>;
    userId: string;
    onSuccess: (orderId: string) => void;
    onSessionReady?: (user: AuthUser) => void;
}

export function CheckoutDialog({
    isOpen,
    onClose,
    items,
    userId,
    onSuccess,
    onSessionReady,
}: CheckoutDialogProps) {
    const [step, setStep] = useState<"details" | "payment" | "success">("details");
    const [paymentMethod, setPaymentMethod] = useState<"transfer" | "wallet" | "cod" | null>(null);
    const [selectedAccountId, setSelectedAccountId] = useState("");
    const [transferNumber, setTransferNumber] = useState("");
    const [paymentNote, setPaymentNote] = useState("");
    const [transferReceipt, setTransferReceipt] = useState("");
    const [paymentProof, setPaymentProof] = useState("");
    const [notes, setNotes] = useState("");
    const [address, setAddress] = useState("");
    const [phone, setPhone] = useState("+967");
    const [governorate, setGovernorate] = useState("");
    const [customerName, setCustomerName] = useState("");
    const [locationLink, setLocationLink] = useState("");

    // --- إعدادات التوصيل المرنة (آلي / يدوي / تفاوض) ---
    const [governoratesList, setGovernoratesList] = useState<any[]>([]);
    const [shippingMethod, setShippingMethod] = useState<"auto" | "manual" | "negotiate">("auto");
    const [selectedGovData, setSelectedGovData] = useState<any>(null);
    const [draftReady, setDraftReady] = useState(false);

    // جلب بيانات العميل والمسودة المحفوظة لاستئناف آخر خطوة توقف عندها
    useEffect(() => {
        if (isOpen) {
            const savedUser = localStorage.getItem("user");
            if (savedUser) {
                try {
                    const userData = JSON.parse(savedUser);
                    if (userData.name) {
                        setCustomerName(userData.name);
                    }
                    if (userData.phone) {
                        let phoneVal = userData.phone;
                        if (!phoneVal.startsWith("+967")) {
                            phoneVal = "+967" + phoneVal.replace(/^\+?967/, "");
                        }
                        setPhone(phoneVal);
                    }
                } catch (e) {
                    console.error("خطأ في قراءة بيانات العميل");
                }
            }

            // ملف العميل الدائم (يبقى بعد نجاح الطلبات السابقة) ثم المسودة فوقه.
            const profile = loadCheckoutProfile(userId);
            if (profile) {
                if (profile.customerName) setCustomerName(profile.customerName);
                if (profile.phone) setPhone(profile.phone);
                if (profile.address) setAddress(profile.address);
                if (profile.governorate) setGovernorate(profile.governorate);
                if (profile.locationLink) setLocationLink(profile.locationLink);
                if (profile.shippingMethod) setShippingMethod(profile.shippingMethod);
                if (profile.paymentMethod) setPaymentMethod(profile.paymentMethod);
                if (profile.selectedAccountId) setSelectedAccountId(profile.selectedAccountId);
            }

            const draft = loadCheckoutDraft(userId);
            if (draft) {
                if (draft.step) setStep(draft.step);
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
                if (draft.locationLink) setLocationLink(draft.locationLink);
                if (draft.shippingMethod) setShippingMethod(draft.shippingMethod);
            }
            setDraftReady(true);
        }
    }, [isOpen, userId]);

    // حفظ المسودة بعد كل تغيير حتى نستأنفها عند العودة
    useEffect(() => {
        if (!isOpen || !draftReady || step === "success") return;
        saveCheckoutDraft(userId, {
            step,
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
            locationLink,
            shippingMethod,
        });
        // ملف العميل الدائم: نفس الحقول الآمنة فقط — بلا رقم حوالة ولا إثباتات.
        saveCheckoutProfile(userId, {
            customerName,
            phone,
            address,
            governorate,
            locationLink,
            shippingMethod,
            paymentMethod,
            selectedAccountId,
        });
    }, [
        isOpen,
        draftReady,
        userId,
        step,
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
        locationLink,
        shippingMethod,
    ]);

    // جلب المحافظات من السيرفر فور فتح النافذة
    useEffect(() => {
        if (isOpen) {
            fetch("/api/governorates")
                .then(res => res.json())
                .then(data => {
                    const govsArray = data.governorates || data || [];
                    setGovernoratesList(Array.isArray(govsArray) ? govsArray : []);
                })
                .catch(err => console.error("Error fetching govs:", err));
        }
    }, [isOpen]);

    const [isProcessing, setIsProcessing] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [orderId, setOrderId] = useState("");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const receiptInputRef = useRef<HTMLInputElement>(null);

    const paymentOptions = usePaymentOptions();
    const walletAccounts = paymentOptions.accounts.filter(
        account => account.type === "WALLET" || account.type === "BANK",
    );
    const selectedAccount = walletAccounts.find(account => account.id === selectedAccountId);

    const safeItems = items || [];

    // 1. حساب صافي سعر المنتجات
    const subtotal = safeItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

    // 2. رسوم التوصيل من الخادم فقط: من جدول المحافظات عند الاختيار الآلي، وإلا صفر
    const shippingFee = shippingMethod === "auto" ? (selectedGovData?.deliveryFee || 0) : 0;

    // 3. المجموع النهائي (سعر المنتجات + رسوم التوصيل)
    const total = subtotal + shippingFee;

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        try {
            // ⚡ تحديد مسار المجلد: إثباتات الدفع / رقم المستخدم
            const folderPath = `/Payment_Proofs/User_${userId || "Guest"}`;

            const result = await uploadImage(file, folderPath);
            if (result.success && result.url) {
                setPaymentProof(result.url);
                toast({
                    title: "تم رفع الصورة",
                    description: "تم الحفظ في السحابة بنجاح",
                });
            } else {
                throw new Error(result.error || "فشل رفع الصورة");
            }
        } catch {
            toast({
                title: "خطأ",
                description: "فشل رفع الصورة",
                variant: "destructive",
            });
        } finally {
            setIsUploading(false);
        }
    };

    const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const folderPath = `/Payment_Proofs/User_${userId || "Guest"}`;
            const result = await uploadImage(file, folderPath);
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

    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            toast({ title: "خطأ", description: "متصفحك لا يدعم مشاركة الموقع", variant: "destructive" });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
                setLocationLink(mapsUrl);
                toast({ title: "تم بنجاح", description: "تم تحديد موقعك بدقة ✓" });
            },
            () => {
                toast({ title: "تنبيه", description: "يرجى السماح بالوصول للموقع لتسهيل التوصيل", variant: "destructive" });
            }
        );
    };

    const handleSubmitOrder = async () => {
        // 1. التحقق من الاسم الكامل (إضافة جديدة)
        if (!customerName || customerName.trim().length < 3) {
            toast({ title: "تنبيه", description: "يرجى التحقق من الاسم وكتابة الاسم الكامل", variant: "destructive" });
            return;
        }

        // 2. التحقق من الهاتف والعنوان (موجود عندك)
        if (!phone || !address) {
            toast({ title: "خطأ", description: "يرجى ملء العنوان ورقم الهاتف", variant: "destructive" });
            return;
        }

        
        // 4. التحقق من طريقة الدفع (موجود عندك)
        if (!paymentMethod) {
            toast({ title: "خطأ", description: "يرجى اختيار طريقة الدفع", variant: "destructive" });
            return;
        }

        // 5. التحقق من تفاصيل الحوالة (موجود عندك)
        if (paymentMethod === "transfer" && !transferNumber) {
            toast({ title: "خطأ", description: "يرجى إدخال رقم الحوالة", variant: "destructive" });
            return;
        }

        // 6. التحقق من اختيار الحساب وصورة الإثبات
        if (paymentMethod === "wallet" && !selectedAccountId) {
            toast({ title: "خطأ", description: "يرجى اختيار محفظة أو بنك للتحويل", variant: "destructive" });
            return;
        }
        if (paymentMethod === "wallet" && !paymentProof) {
            toast({ title: "خطأ", description: "يرجى رفع صورة إثبات التحويل", variant: "destructive" });
            return;
        }

        // معالجة ذكية: إضافة كلمة "محافظة" تلقائياً إذا لم تكن موجودة
        let finalGovernorate = governorate.trim();
        if (finalGovernorate && !finalGovernorate.startsWith("محافظة")) {
            finalGovernorate = "محافظة " + finalGovernorate;
        }

        // --- بداية معالجة الطلب في السيرفر ---
        setIsProcessing(true);
        try {
            // المستخدم المسجّل: هويته من الجلسة (كوكي HttpOnly) — بلا توكن محلي.
            let effectiveUserId = userId;

            if (!effectiveUserId) {
                const identity = await ensureCheckoutIdentity({
                    name: customerName,
                    phone,
                });
                effectiveUserId = identity.user.id;
                onSessionReady?.(identity.user);
            }

            const response = await fetch("/api/orders", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    customerId: effectiveUserId,
                    idempotencyKey: getOrderIdempotencyKey(effectiveUserId, safeItems),
                    customerName,
                    locationLink,
                    items: safeItems.map(item => ({
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price,
                        color: item.color,
                    })),
                    totalAmount: total,
                    address,
                    phone,
                    governorate,
                    governorateId: shippingMethod === "auto" ? selectedGovData?.id : undefined,
                    notes: notes || undefined,
                    paymentMethod,
                    paymentAccountId: paymentMethod === "wallet" ? selectedAccountId : undefined,
                    paymentDetails: paymentMethod === "transfer"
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
                // 1. التقاط وتجهيز بيانات الرسالة (قبل تفريغ السلة)
                const currentSubtotal = subtotal;
                const currentTotal = total;
                const currentShippingFee = shippingFee;

                const productsListStr = safeItems.map(item =>
                    `• ${item.nameAr} ${item.color ? `(اللون: ${item.color})` : ''}\n` +
                    `  🔹 العدد: ${item.quantity}\n` +
                    `  🖼️ صورة المنتج: ${item.image}`
                ).join('\n-------------------------\n');

                const paymentInfoStr = paymentMethod === "transfer"
                    ? `🔹 طريقة الدفع: حوالة\n🔢 رقم الحوالة: ${transferNumber}${paymentNote ? `\n📝 ملاحظة الدفع: ${paymentNote}` : ""}${transferReceipt ? "\n🖼️ سند الحوالة مرفق" : ""}`
                    : paymentMethod === "cod"
                      ? "🔹 طريقة الدفع: عند التسليم — يُحتسب بعد الوصول"
                      : `🔹 طريقة الدفع: ${selectedAccount?.title || "محفظة/بنك"}\n🖼️ إثبات الدفع: ${paymentProof}`;

                const autoMessage = `*طلب جديد من متجر زينة* 🛒\n\n` +
                    `👤 *بيانات العميل:*\n` +
                    `• الاسم: ${customerName}\n` +
                    `• الهاتف: ${phone}\n` +
                    `• المحافظة: ${governorate}\n` +
                    `• العنوان: ${address}\n` +
                    `📍 *الموقع:* ${locationLink || 'لم يتم مشاركة الموقع'}\n\n` +
                    `📦 *المنتجات المطلوبة:*\n${productsListStr}\n\n` +
                    `💰 *الملخص المالي:*\n` +
                    `• قيمة المنتجات: ${currentSubtotal.toLocaleString("en-US")} ر.ي\n` +
                    `• رسوم التوصيل: ${currentShippingFee.toLocaleString("en-US")} ر.ي\n` +
                    `• *الإجمالي الكلي: ${currentTotal.toLocaleString("en-US")} ر.ي*\n\n` +
                    `💳 *بيانات الدفع:*\n${paymentInfoStr}\n\n` +
                    `📝 *ملاحظات:* ${notes || 'لا يوجد'}\n` +
                    `-------------------------\n` +
                    `رقم الطلب: #${data.order.id.slice(-8)}`;

                // 2. تحديث واجهة التطبيق
                clearCheckoutDraft(effectiveUserId);
                clearOrderIdempotencyKey(effectiveUserId);
                setDraftReady(false);
                setOrderId(data.order.id);
                setStep("success");
                toast({ title: "تم", description: "تم إنشاء الطلب بنجاح، جاري تحويلك للواتساب..." });

                // 3. التوجيه التلقائي الإجباري للواتساب (بعد ثانية ونصف)
                setTimeout(() => {
                    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(autoMessage)}`, '_blank');
                    // 4. تفريغ السلة "بعد" إرسال البيانات للواتساب
                    onSuccess(data.order.id);
                }, 1500);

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
        // 1. تجهيز قائمة المنتجات مع (الألوان + العدد + رابط الصورة السحابي)
        const productsList = safeItems.map(item =>
            `• ${item.nameAr} ${item.color ? `(اللون: ${item.color})` : ''}\n` +
            `  🔹 العدد: ${item.quantity}\n` +
            `  🖼️ رابط الصورة (ImageKit): ${item.image}\n`
        ).join('-------------------------\n');

        // 2. تجهيز معلومات الدفع (تشمل رابط صورة الإثبات السحابي أيضاً)
        const paymentInfo = paymentMethod === "transfer"
            ? `🔹 طريقة الدفع: حوالة\n🔢 رقم الحوالة: ${transferNumber}${paymentNote ? `\n📝 ملاحظة الدفع: ${paymentNote}` : ""}${transferReceipt ? "\n🖼️ سند الحوالة مرفق" : ""}`
            : paymentMethod === "cod"
              ? "🔹 طريقة الدفع: عند التسليم — يُحتسب بعد الوصول"
              : `🔹 طريقة الدفع: ${selectedAccount?.title || "محفظة/بنك"}\n🖼️ رابط إثبات الدفع: ${paymentProof}`;

        // 3. بناء الرسالة "الحنان الطنان" المتكاملة
        const message = `*طلب جديد من متجر زينة* 🛒

👤 *بيانات العميل:*
• الاسم: ${customerName}
• الهاتف: ${phone}
• المحافظة: ${governorate}
• العنوان: ${address}
📍 *رابط الموقع (Google Maps):* ${locationLink || 'لم يتم مشاركة الموقع'}

📦 *المنتجات المطلوبة:*
 ${productsList}

💰 *الملخص المالي:*
• قيمة المنتجات: ${subtotal.toLocaleString("en-US")} ر.ي
• رسوم التوصيل: ${shippingFee.toLocaleString("en-US")} ر.ي
• *الإجمالي الكلي: ${total.toLocaleString("en-US")} ر.ي*

💳 *بيانات التحويل:*
 ${paymentInfo}

📝 *ملاحظات إضافية:* ${notes || 'لا يوجد'}

-------------------------
رقم الطلب: #${(orderId?.slice(-8) || "—")}`;

        // 4. فتح الرابط في الواتساب
        const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
        window.open(url, '_blank');
    };

    const resetState = () => {
        clearCheckoutDraft(userId);
        setDraftReady(false);
        setStep("details");
        setPaymentMethod(null);
        setSelectedAccountId("");
        setTransferNumber("");
        setPaymentNote("");
        setTransferReceipt("");
        setPaymentProof("");
        setNotes("");
        setOrderId("");
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-2xl lg:max-w-4xl">
                {/* ====== رأس النافذة + مؤشر الخطوات ====== */}
                <div className="sticky top-0 z-20 border-b border-[var(--z-border)] bg-gradient-to-l from-[var(--z-surface-muted)] via-[var(--z-surface)] to-[var(--z-surface-muted)] px-4 pb-4 pt-5 sm:px-7">
                    <DialogHeader className="p-0">
                        <DialogTitle className="text-center text-lg font-bold text-[var(--z-text)] sm:text-xl">
                            {step === "payment" && "اختيار طريقة الدفع"}
                            {step === "details" && "تفاصيل الطلب"}
                            {step === "success" && "تم الطلب بنجاح ✓"}
                        </DialogTitle>
                    </DialogHeader>

                    {/* مؤشر الخطوات (رقمي) */}
                    {step !== "success" && (
                        <div className="mt-4 flex items-center justify-center gap-2">
                            {(["details", "payment"] as const).map((item, index) => {
                                const activeIndex =
                                    step === "details" ? 0 : 1;
                                const isActive = index <= activeIndex;
                                return (
                                    <div key={item} className="flex items-center gap-2">
                                        <span
                                            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                                                isActive
                                                    ? "bg-gradient-to-br from-[#C9A962] to-[#B8956E] text-white shadow"
                                                    : "bg-[var(--z-surface-muted)] text-[var(--z-text-subtle)]"
                                            }`}
                                        >
                                            {index + 1}
                                        </span>
                                        {index === 0 && (
                                            <span className="h-px w-10 bg-[var(--z-border-strong)] sm:w-16" />
                                        )}
                                    </div>
                                );
                            })}
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--z-surface-muted)] text-xs font-bold text-[var(--z-text-subtle)]">
                                3
                            </span>
                        </div>
                    )}
                </div>

                {/* ====== المحتوى ====== */}
                <div className="px-4 py-5 sm:px-7 sm:py-6">
                    <AnimatePresence mode="wait">
                        {/* ==================== الخطوة 1: تفاصيل الطلب ==================== */}
                        {step === "details" && (
                            <motion.div
                                key="details"
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -16 }}
                                transition={{ duration: 0.25 }}
                                className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
                            >
                                {/* ----- العمود الرئيسي: بيانات الطلب ----- */}
                                <div className="space-y-4">
                                    {/* 1. حقل الاسم الكامل */}
                                    <div className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 shadow-sm sm:p-5">
                                        <Label className="text-[var(--z-text)] font-bold">الاسم الكامل *</Label>
                                        <Input
                                            placeholder="اكتب اسم المستلم الكامل"
                                            value={customerName}
                                            onChange={(e) => setCustomerName(e.target.value)}
                                            className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
                                        />
                                    </div>

                                    {/* Shipping Details */}
                                    <div className="space-y-4 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 shadow-sm sm:p-5">
                                        <div>
                                            <Label>رقم الهاتف *</Label>
                                            <Input
                                                placeholder="+967700000000"
                                                value={phone}
                                                onChange={(e) => {
                                                    let val = e.target.value;
                                                    // منع العميل من مسح المفتاح +967
                                                    if (!val.startsWith("+967")) {
                                                        val = "+967" + val.replace(/^\\+?967/, "");
                                                    }
                                                    setPhone(val);
                                                }}
                                                className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
                                                dir="ltr"
                                            />
                                        </div>

                                        {/* --- قسم التوصيل المرن --- */}
                                        <div className="space-y-4 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-4">
                                            <Label className="text-[var(--z-text)] font-bold">طريقة حساب رسوم التوصيل:</Label>

                                            {/* أزرار اختيار النوع */}
                                            <div className="flex flex-wrap gap-2">
                                                <Button
                                                    type="button" variant={shippingMethod === "auto" ? "default" : "outline"} size="sm"
                                                    onClick={() => setShippingMethod("auto")} className="rounded-full"
                                                >آلي (من القائمة)</Button>
                                                <Button
                                                    type="button" variant={shippingMethod === "manual" ? "default" : "outline"} size="sm"
                                                    onClick={() => { setShippingMethod("manual"); setSelectedGovData(null); }} className="rounded-full"
                                                >يدوي (إدخال المحافظة)</Button>
                                                <Button
                                                    type="button" variant={shippingMethod === "negotiate" ? "default" : "outline"} size="sm"
                                                    onClick={() => { setShippingMethod("negotiate"); setSelectedGovData(null); }} className="rounded-full"
                                                >اتفاق عبر الواتساب</Button>
                                            </div>

                                            {/* 1. لو اختار آلي: يظهر له دروب داون للمحافظات */}
                                            {shippingMethod === "auto" && (
                                                <div className="space-y-2">
                                                    <Label className="text-xs">اختر المحافظة من القائمة:</Label>
                                                    <select
                                                        className="w-full p-3 rounded-lg border border-[var(--z-border)] bg-[var(--z-surface)] text-sm outline-none focus:border-[#C9A962] h-12"
                                                        value={governorate}
                                                        onChange={(e) => {
                                                            const gov = governoratesList.find(g => g.nameAr === e.target.value);
                                                            setGovernorate(e.target.value);
                                                            setSelectedGovData(gov);
                                                        }}
                                                    >
                                                        <option value="">-- اختر المحافظة --</option>
                                                        {governoratesList.map((gov) => (
                                                            <option key={gov.id} value={gov.nameAr}>
                                                                {gov.nameAr} (التوصيل: {gov.deliveryFee} ر.ي)
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            {/* 2. لو اختار يدوي: يظهر له اسم المحافظة وسعرها */}
                                            {shippingMethod === "manual" && (
                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                    <div>
                                                        <Label className="text-xs">المحافظة:</Label>
                                                        <Input
                                                            placeholder="مثلاً: صنعاء" value={governorate}
                                                            onChange={(e) => setGovernorate(e.target.value)} className="mt-1 h-11 border-[var(--z-border)] focus:border-[#C9A962]"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {/* 3. لو اختار تفاوض: تظهر رسالة بسيطة */}
                                            {shippingMethod === "negotiate" && (
                                                <div className="text-xs text-blue-600 bg-blue-50 p-3 rounded-lg">
                                                    سيتم الاتفاق على سعر التوصيل المناسب عند مراسلتنا في الواتساب.
                                                </div>
                                            )}
                                        </div>

                                        {/* قسم العنوان مع ميزة مشاركة الموقع الفعلي */}
                                        <div className="space-y-3">
                                            <div>
                                                <Label className="text-[var(--z-text)] font-bold">العنوان التفصيلي *</Label>
                                                <Input
                                                    placeholder="المدينة، الحي، الشارع، قرب..."
                                                    value={address}
                                                    onChange={(e) => setAddress(e.target.value)}
                                                    className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
                                                />
                                            </div>

                                            {/* --- إضافة ميزة زر مشاركة الموقع (Google Maps) --- */}
                                            <div className="pt-1">
                                                <Button
                                                    type="button"
                                                    variant={locationLink ? "default" : "outline"}
                                                    className={`h-12 w-full gap-2 transition-all duration-300 ${
                                                        locationLink
                                                            ? "bg-green-600 hover:bg-green-700 text-white border-none shadow-md"
                                                            : "border-[#C9A962] text-[var(--z-text-soft)] hover:bg-[var(--z-surface)]"
                                                    }`}
                                                    onClick={handleGetLocation}
                                                >
                                                    {/* أيقونة الموقع */}
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
                                                    {locationLink ? "تم تحديد موقعك بنجاح ✓" : "إرسال موقعي الحالي (Google Maps)"}
                                                </Button>

                                                {locationLink && (
                                                    <p className="text-[10px] text-green-600 mt-2 text-center font-bold animate-pulse">
                                                        تم ربط الإحداثيات بنجاح وسوف تظهر للمساعد في الواتساب
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* ----- العمود الجانبي: ملخص الطلب ----- */}
                                <div className="lg:sticky lg:top-32">
                                    <div className="rounded-2xl border border-[var(--z-border)] bg-gradient-to-b from-[var(--z-surface-muted)] to-[var(--z-surface)] p-4 shadow-sm sm:p-5">
                                        <p className="font-bold mb-3 text-[var(--z-text)]">ملخص الطلب</p>
                                        <div className="space-y-2 text-sm">
                                            {/* السطر الأصلي عندك (سنبقي عليه) */}
                                            <div className="flex justify-between">
                                                <span>المنتجات ({safeItems.length})</span>
                                                <span>{subtotal.toLocaleString("en-US")} ر.ي</span>
                                            </div>

                                            {/* --- الإضافة الأولى: سطر صافي المنتجات (للتوضيح) --- */}
                                            <div className="flex justify-between text-xs text-gray-500 pl-2">
                                                <span>صافي المنتجات:</span>
                                                <span>{subtotal.toLocaleString("en-US")} ر.ي</span>
                                            </div>

                                            {/* --- الإضافة الثانية: سطر رسوم التوصيل (القلب النابض) --- */}
                                            <div className="flex justify-between text-blue-600 font-medium pb-2">
                                                <span>رسوم التوصيل ({
                                                    shippingMethod === 'auto' ? `محافظة ${governorate || 'مختارة'}` :
                                                        shippingMethod === 'manual' ? 'يدوي' :
                                                            'اتفاق في الواتساب'
                                                }):</span>
                                                <span>{shippingMethod === "auto" ? `${shippingFee.toLocaleString("en-US")} ر.ي` : "يُحدد لاحقاً"}</span>
                                            </div>

                                            {/* السطر الأصلي عندك (سنبقي عليه كما هو) */}
                                            <div className="flex justify-between font-bold text-lg pt-2 border-t border-gray-200">
                                                <span>المجموع</span>
                                                <span className="text-[var(--gold-dark)]">{total.toLocaleString("en-US")} ر.ي</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Continue Button */}
                                    <Button
                                        className="mt-4 h-12 w-full rounded-xl bg-gradient-to-l from-[#C9A962] to-[#B8956E] text-base font-bold text-white shadow-lg hover:from-[#B8956E] hover:to-[#9A7B4F]"
                                        size="lg"
                                        onClick={() => setStep("payment")}
                                        disabled={!customerName || !phone || !address}
                                    >
                                        متابعة
                                        <ArrowRight className="h-4 w-4 mr-2" />
                                    </Button>
                                </div>
                            </motion.div>
                        )}

                        {/* ==================== الخطوة 2: طريقة الدفع ==================== */}
                        {step === "payment" && (
                            <motion.div
                                key="payment"
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -16 }}
                                transition={{ duration: 0.25 }}
                                className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
                            >
                                {/* ----- العمود الرئيسي: الدفع ----- */}
                                <div className="space-y-4">
                                    {/* --- رسالة الترحيب الفخمة (إضافة جديدة) --- */}
                                    <div className="bg-gradient-to-r from-[var(--z-surface)] to-[var(--z-surface-muted)] border border-[#C9A962]/30 rounded-2xl p-4 sm:p-5 text-center shadow-sm relative overflow-hidden">
                                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#C9A962] to-transparent opacity-70"></div>
                                        <h3 className="text-lg font-black text-[var(--z-text)] mb-1 flex items-center justify-center gap-2">
                                            ✨ أهلاً بكِ في زينة ✨
                                        </h3>
                                        <p className="text-xs sm:text-sm text-[var(--z-text-soft)] font-medium leading-relaxed">
                                            أنتِ على بُعد خطوة واحدة من إتمام أناقتك.. <br />
                                            اختاري طريقة الدفع المناسبة وسنتكفل بالباقي.
                                        </p>
                                    </div>

                                    {/* Payment Methods */}
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <Button
                                            variant={paymentMethod === "transfer" ? "default" : "outline"}
                                            className={`h-auto w-full justify-start gap-3 rounded-2xl border-[var(--z-border)] p-4 text-right transition-all ${
                                                paymentMethod === "transfer"
                                                    ? "border-[#C9A962] bg-gradient-to-l from-[#C9A962] to-[#B8956E] text-white shadow-md"
                                                    : "bg-[var(--z-surface)] text-[var(--z-text)] hover:border-[#C9A962]/60"
                                            }`}
                                            onClick={() => {
                                                void paymentOptions.ensureLoaded();
                                                setPaymentMethod("transfer");
                                            }}
                                        >
                                            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                                paymentMethod === "transfer" ? "bg-white/20" : "bg-[var(--z-surface-muted)] text-[#C9A962]"
                                            }`}>
                                                <Banknote className="h-5 w-5" />
                                            </span>
                                            <span className="text-right">
                                                <span className="block font-bold">حوالة</span>
                                                <span className="block text-xs opacity-70">تحويل عبر مكاتب الصرافة</span>
                                            </span>
                                        </Button>

                                        <Button
                                            variant={paymentMethod === "wallet" ? "default" : "outline"}
                                            className={`h-auto w-full justify-start gap-3 rounded-2xl border-[var(--z-border)] p-4 text-right transition-all ${
                                                paymentMethod === "wallet"
                                                    ? "border-[#C9A962] bg-gradient-to-l from-[#C9A962] to-[#B8956E] text-white shadow-md"
                                                    : "bg-[var(--z-surface)] text-[var(--z-text)] hover:border-[#C9A962]/60"
                                            }`}
                                            onClick={() => {
                                                void paymentOptions.ensureLoaded();
                                                setPaymentMethod("wallet");
                                            }}
                                        >
                                            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                                paymentMethod === "wallet" ? "bg-white/20" : "bg-[var(--z-surface-muted)] text-[#C9A962]"
                                            }`}>
                                                <Wallet className="h-5 w-5" />
                                            </span>
                                            <span className="text-right">
                                                <span className="block font-bold">محافظ وبنوك</span>
                                                <span className="block text-xs opacity-70">اختر من الحسابات المضافة</span>
                                            </span>
                                        </Button>

                                        <Button
                                            variant={paymentMethod === "cod" ? "default" : "outline"}
                                            className={`h-auto w-full justify-start gap-3 rounded-2xl border-[var(--z-border)] p-4 text-right transition-all ${
                                                paymentMethod === "cod"
                                                    ? "border-[#C9A962] bg-gradient-to-l from-[#C9A962] to-[#B8956E] text-white shadow-md"
                                                    : "bg-[var(--z-surface)] text-[var(--z-text)] hover:border-[#C9A962]/60"
                                            }`}
                                            onClick={() => setPaymentMethod("cod")}
                                        >
                                            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                                paymentMethod === "cod" ? "bg-white/20" : "bg-[var(--z-surface-muted)] text-[#C9A962]"
                                            }`}>
                                                <Truck className="h-5 w-5" />
                                            </span>
                                            <span className="text-right">
                                                <span className="block font-bold">الدفع عند التسليم</span>
                                                <span className="block text-xs opacity-70">يُحتسب المبلغ بعد وصول الطلب</span>
                                            </span>
                                        </Button>
                                    </div>

                                    {/* Transfer Details */}
                                    {paymentMethod === "transfer" && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: "auto" }}
                                            className="space-y-3 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-muted)] p-4 sm:p-5"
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
                                                <p className="text-xs text-amber-700">بيانات الحوالة غير مضافة بعد من لوحة الإعدادات.</p>
                                            )}
                                            <div className="pt-2">
                                                <Label htmlFor="checkout-transfer-number">رقم الحوالة *</Label>
                                                <Input
                                                    id="checkout-transfer-number"
                                                    placeholder="أدخلي رقم الحوالة"
                                                    value={transferNumber}
                                                    onChange={(e) => setTransferNumber(e.target.value)}
                                                    className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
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
                                                    className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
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
                                                    className="mt-2 h-12 w-full rounded-xl border-[var(--z-border)] text-[var(--z-text-soft)] hover:border-[#C9A962] hover:bg-[var(--z-surface-muted)]"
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
                                                    <div className="mt-3 overflow-hidden rounded-xl border border-[var(--z-border)]">
                                                        <OptimizedImage src={transferReceipt} alt="سند الحوالة" width={800} height={400} sizes="(max-width: 767px) 100vw, 480px" className="h-40 w-full object-cover" />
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
                                            className="space-y-3 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 sm:p-5"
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
                                                    className="space-y-3 rounded-xl bg-[var(--z-surface-muted)] p-4"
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
                                                            className="mt-2 h-12 w-full rounded-xl border-[var(--z-border)] text-[var(--z-text-soft)] hover:border-[#C9A962] hover:bg-[var(--z-surface-muted)]"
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
                                                            <div className="mt-3 overflow-hidden rounded-xl border border-[var(--z-border)]">
                                                                <OptimizedImage src={paymentProof} alt="إثبات الدفع" width={800} height={400} sizes="(max-width: 767px) 100vw, 480px" className="h-40 w-full object-cover" />
                                                            </div>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </motion.div>
                                    )}

                                    {paymentMethod === "cod" && (
                                        <div className="rounded-2xl border border-[#C9A962]/30 bg-[var(--z-surface-muted)] p-4 text-sm leading-relaxed text-[var(--z-text-soft)]">
                                            لا تدفعي الآن. سيُحتسب المبلغ ويُسجَّل في النظام فقط بعد تأكيد وصول الطلب إليك.
                                        </div>
                                    )}

                                    {/* Notes */}
                                    <div className="rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-4 sm:p-5">
                                        <Label>ملاحظات (اختياري)</Label>
                                        <Input
                                            placeholder="أي ملاحظات إضافية..."
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                            className="mt-2 h-12 border-[var(--z-border)] focus:border-[#C9A962]"
                                        />
                                    </div>
                                </div>

                                {/* ----- العمود الجانبي: ملخص الدفع ----- */}
                                <div className="space-y-4 lg:sticky lg:top-32">
                                    {/* ملخص الطلب (نفس البيانات) */}
                                    <div className="rounded-2xl border border-[var(--z-border)] bg-gradient-to-b from-[var(--z-surface-muted)] to-[var(--z-surface)] p-4 shadow-sm sm:p-5">
                                        <p className="font-bold mb-3 text-[var(--z-text)]">ملخص الطلب</p>
                                        <div className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span>المنتجات ({safeItems.length})</span>
                                                <span>{subtotal.toLocaleString("en-US")} ر.ي</span>
                                            </div>

                                            <div className="flex justify-between text-xs text-gray-500 pl-2">
                                                <span>صافي المنتجات:</span>
                                                <span>{subtotal.toLocaleString("en-US")} ر.ي</span>
                                            </div>

                                            <div className="flex justify-between text-blue-600 font-medium pb-2">
                                                <span>رسوم التوصيل ({
                                                    shippingMethod === 'auto' ? `محافظة ${governorate || 'مختارة'}` :
                                                        shippingMethod === 'manual' ? 'يدوي' :
                                                            'اتفاق في الواتساب'
                                                }):</span>
                                                <span>{shippingMethod === "auto" ? `${shippingFee.toLocaleString("en-US")} ر.ي` : "يُحدد لاحقاً"}</span>
                                            </div>

                                            <div className="flex justify-between font-bold text-lg pt-2 border-t border-gray-200">
                                                <span>المجموع</span>
                                                <span className="text-[var(--gold-dark)]">{total.toLocaleString("en-US")} ر.ي</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Payment Method Summary */}
                                    <div className="rounded-2xl border border-[#C9A962]/30 bg-[var(--gold)]/10 p-4 text-sm">
                                        <p className="font-medium">طريقة الدفع:</p>
                                        <p>
                                            {paymentMethod === "transfer"
                                                ? `حوالة - رقم: ${transferNumber}`
                                                : paymentMethod === "cod"
                                                  ? "الدفع عند التسليم"
                                                  : `${selectedAccount?.title || "محفظة/بنك"} - تم إرفاق صورة`}
                                        </p>
                                    </div>

                                    {/* Submit Button */}
                                    <Button
                                        className="h-12 w-full rounded-xl bg-gradient-to-l from-[#C9A962] to-[#B8956E] text-base font-bold text-white shadow-lg hover:from-[#B8956E] hover:to-[#9A7B4F]"
                                        size="lg"
                                        onClick={handleSubmitOrder}
                                        disabled={isProcessing}
                                    >
                                        {isProcessing ? (
                                            <Loader2 className="h-5 w-5 animate-spin" />
                                        ) : (
                                            "تأكيد الطلب"
                                        )}
                                    </Button>

                                    <Button
                                        variant="ghost"
                                        className="h-11 w-full rounded-xl text-[var(--z-text-soft)] hover:bg-[var(--z-surface-muted)]"
                                        onClick={() => setStep("details")}
                                    >
                                        العودة
                                    </Button>
                                </div>
                            </motion.div>
                        )}

                        {/* ==================== الخطوة 3: النجاح ==================== */}
                        {step === "success" && (
                            <motion.div
                                key="success"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="text-center py-6 space-y-4"
                            >
                                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                                    <CheckCircle className="h-10 w-10 text-green-600" />
                                </div>

                                <div>
                                    <p className="text-lg font-bold">تم إنشاء طلبك بنجاح!</p>
                                    <p className="text-sm text-gray-500 mt-1">
                                        رقم الطلب: <span className="font-mono font-bold">#{(orderId?.slice(-8) || "—")}</span>
                                    </p>
                                </div>

                                <div className="p-4 bg-gray-50 rounded-lg text-right">
                                    <p className="text-sm font-medium mb-2">المنتجات المطلوبة:</p>
                                    <div className="space-y-2">
                                        {safeItems.map((item) => (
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

                                <Button
                                    className="w-full bg-green-600 hover:bg-green-700"
                                    size="lg"
                                    onClick={openWhatsApp}
                                >
                                    <MessageCircle className="h-5 w-5 ml-2" />
                                    إرسال الطلب للواتساب
                                </Button>

                                <p className="text-xs text-gray-500">
                                    سيتم التواصل معك قريباً لتأكيد الطلب
                                </p>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </DialogContent>
        </Dialog>
    );
}
