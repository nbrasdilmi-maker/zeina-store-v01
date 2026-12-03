"use client";
import { useEffect, useState, type ReactNode } from "react";
import { uploadImage } from "@/lib/upload";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { MERCHANT_ROLE_FROZEN } from "@/lib/role-freeze";
import {
    Mail,
    Lock,
    User,
    Phone,
    MapPin,
    ArrowLeft,
    Loader2,
    CheckCircle,
    XCircle,
    AlertCircle,
    Info,
    Store,
    CreditCard,
    Upload,
    Eye,
    EyeOff,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  clearAuthSession,
  detachPushFromCurrentSession,
} from "@/lib/client-session";

interface AuthModalsProps {
    isOpen: boolean;
    onClose: () => void;
    defaultTab?: "login" | "register";
}

// Password strength checker
function checkPasswordStrength(password: string): {
    score: number;
    checks: { label: string; passed: boolean }[];
} {
    return {
        score: [
            password.length >= 8,
            /[A-Z]/.test(password),
            /[a-z]/.test(password),
            /\d/.test(password),
            /[!@#$%^&*(),.?":{}|<>]/.test(password),
        ].filter(Boolean).length,
        checks: [
            { label: "8 أحرف على الأقل", passed: password.length >= 8 },
            { label: "حرف كبير (A-Z)", passed: /[A-Z]/.test(password) },
            { label: "حرف صغير (a-z)", passed: /[a-z]/.test(password) },
            { label: "رقم (0-9)", passed: /\d/.test(password) },
        ],
    };
}

// زر جوجل مشترك بين تبويبي الدخول وإنشاء الحساب — نفس الرابط ونفس الشكل
function GoogleAuthButton() {
    return (
        <Button
            type="button"
            variant="outline"
            className="h-11 w-full border-[var(--gold)]/25 text-sm font-medium transition-[background-color,border-color,box-shadow] hover:border-[var(--gold)]/50 hover:bg-[var(--gold-light)]/10 active:scale-[0.96]"
            onClick={() => {
                window.location.href = "/api/auth/google";
            }}
        >
            <svg className="ml-2 h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
            </svg>
            المتابعة بواسطة Google
        </Button>
    );
}

// فاصل بصري بين الدخول عبر جوجل والدخول بالبريد
function AuthDivider() {
    return (
        <div className="relative my-1">
            <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-[var(--gold)]/15" />
            </div>
            <div className="relative flex justify-center text-xs">
                <span className="bg-white px-2 text-[var(--muted-foreground)]">أو</span>
            </div>
        </div>
    );
}

// رسالة خطأ بجانب الحقل بدل الاعتماد على القائمة العامة فقط
function FieldError({ message }: { message?: string }) {
    if (!message) return null;
    return (
        <p role="alert" className="mt-1 flex items-start gap-1 text-xs text-red-600">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{message}</span>
        </p>
    );
}

// ربط رسائل التحقق الحالية بالحقل المناسب — لا تغيير في دوال التحقق ولا في الإرسال
const FIELD_ERROR_WORDS: Record<string, string[]> = {
    name: ["الاسم يجب"],
    email: ["البريد الإلكتروني"],
    password: ["كلمة المرور ضعيفة", "8 أحرف"],
    confirmPassword: ["متطابقة"],
    phone: ["الهاتف", "الجوال"],
    address: ["العنوان طويل"],
    storeName: ["اسم المحل"],
    storeType: ["نوع المنتجات"],
    fullName: ["الاسم الكامل مطلوب"],
    identityCardImage: ["البطاقة الشخصية"],
    resetEmail: ["البريد الإلكتروني"],
    newPassword: ["كلمة المرور"],
};

// رأس الخطوة: أيقونة + عنوان + سطر مساعد — عرض فقط
function RegisterStepHeader({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
    return (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--gold)]/15 bg-[var(--muted)]/40 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--gold-light)]/20 text-[var(--gold-dark)]">
                {icon}
            </span>
            <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--foreground)]">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted-foreground)]">{description}</p>
            </div>
        </div>
    );
}

// شريط تقدّم من أربع مراحل — عرض فقط
function RegisterProgress({ step }: { step: 1 | 2 | 3 | 4 }) {
    return (
        <div className="flex items-center gap-2" aria-label={`الخطوة ${step} من 4`}>
            {([1, 2, 3, 4] as const).map((level) => (
                <div
                    key={level}
                    className={`h-1 flex-1 rounded-full ${level <= step ? "bg-[var(--gold)]" : "bg-[var(--muted)]"}`}
                />
            ))}
            <span className="shrink-0 text-xs tabular-nums text-[var(--muted-foreground)]">الخطوة {step} من 4</span>
        </div>
    );
}

// أزرار التنقل المشتركة بين الخطوات — عرض فقط
function RegisterNavButtons({ showBack = true, isFinal = false, isLoading, onBack, onSubmit }: {
    showBack?: boolean;
    isFinal?: boolean;
    isLoading: boolean;
    onBack: () => void;
    onSubmit: () => void;
}) {
    return (
        <div className="flex gap-2 pt-1">
            {showBack && (
                <Button
                    type="button"
                    variant="outline"
                    onClick={onBack}
                    className="h-11 flex-1 border-[var(--gold)]/25 transition-transform active:scale-[0.96]"
                >
                    رجوع
                </Button>
            )}
            <Button
                type="button"
                onClick={onSubmit}
                disabled={isLoading}
                className={`h-11 bg-gradient-to-r from-[var(--gold-light)] to-[var(--gold)] transition-transform hover:from-[var(--gold)] hover:to-[var(--gold-dark)] active:scale-[0.96] ${showBack ? "flex-[2]" : "w-full"}`}
            >
                {isFinal ? (isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : "إنشاء حساب") : "التالي"}
            </Button>
        </div>
    );
}

/** المرحلة التي توقّف عندها المستخدم أثناء استعادة كلمة المرور (محفوظة في التبويب فقط). */
const RESET_FLOW_KEY = "zeina:reset-flow";
type ResetFlowStep = "email" | "verify";

function readResetFlow(): { step: ResetFlowStep; email: string } | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = window.sessionStorage.getItem(RESET_FLOW_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
            (parsed?.step === "email" || parsed?.step === "verify") &&
            typeof parsed.email === "string"
        ) {
            return { step: parsed.step, email: parsed.email };
        }
    } catch {
        // تخزين معطّل أو بيانات قديمة — نتجاهلها بأمان.
    }
    return null;
}

function saveResetFlow(step: ResetFlowStep, email: string): void {
    if (typeof window === "undefined") return;
    try {
        window.sessionStorage.setItem(RESET_FLOW_KEY, JSON.stringify({ step, email }));
    } catch {
        // لا يؤثر على التدفّق إن كان التخزين غير متاح.
    }
}

function clearResetFlow(): void {
    if (typeof window === "undefined") return;
    try {
        window.sessionStorage.removeItem(RESET_FLOW_KEY);
    } catch {
        // لا شيء نفعله.
    }
}

export function AuthModals({ isOpen, onClose, defaultTab = "login" }: AuthModalsProps) {
    const prefersReducedMotion = useReducedMotion();
    const [activeTab, setActiveTab] = useState(defaultTab);
    // حالات واجهة فقط للعرض — لا تؤثر على بيانات الطلب ولا على دوال التحقق
    const [showPassword, setShowPassword] = useState(false);
    // حالة واجهة فقط لتقسيم نموذج "حساب جديد" إلى خطوتين — لا تؤثر على بيانات الطلب
    const [registerStep, setRegisterStep] = useState<1 | 2 | 3 | 4>(1);
    const [step, setStep] = useState<"form" | "verify">("form");
    const [userId, setUserId] = useState<string>("");
    const [isLoading, setIsLoading] = useState(false);
    const [verificationCode, setVerificationCode] = useState(["", "", "", "", "", ""]);
    // رمز استعادة كلمة المرور: حقل واحد بدل 6 خانات (طلب صاحب المشروع).
    const [resetToken, setResetToken] = useState("");
    const [isMerchantVerify, setIsMerchantVerify] = useState(false);

    // Validation errors state
    const [validationErrors, setValidationErrors] = useState<string[]>([]);
    const [serverError, setServerError] = useState<string>("");

    // استخراج رسالة الحقل من رسائل التحقق الموجودة — عرض فقط
    const fieldErrorFor = (key: string) =>
        validationErrors.find((error) =>
            (FIELD_ERROR_WORDS[key] || []).some((word) => error.includes(word))
        ) || "";

    // Login form state
    const [loginData, setLoginData] = useState({
        email: "",
        password: "",
    });

    // Register form state
    const [registerData, setRegisterData] = useState({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        phone: "",
        address: "",
    });

    // Merchant form state
    const [merchantData, setMerchantData] = useState({
        storeName: "",
        storeType: "",
        fullName: "",
        phone: "",
        email: "",
        address: "",
        identityCardImage: "",
        jeibWallet: "",
        kashWallet: "",
        jawaliWallet: "",
        transferInfo: "",
        password: "",
        confirmPassword: "",
    });
    // Image upload state for merchant
    const [isUploadingIdentity, setIsUploadingIdentity] = useState(false);

    // Forgot password state
    const [showForgotPassword, setShowForgotPassword] = useState(false);
    const [resetEmail, setResetEmail] = useState("");
    const [resetStep, setResetStep] = useState<"email" | "verify" | "success">("email");
    const [newPassword, setNewPassword] = useState("");

    // العودة للنافذة تُكمل من المرحلة التي توقّف عندها (مثلاً بعد الرجوع من البريد).
    useEffect(() => {
        if (!isOpen) return;
        const flow = readResetFlow();
        if (!flow) return;
        let cancelled = false;
        // تأجيل التطبيق خارج جسم الeffect: يمنع setState المتزامن ويحافظ على تطابق الخادم والعميل.
        queueMicrotask(() => {
            if (cancelled) return;
            setActiveTab("login");
            setShowForgotPassword(true);
            setResetStep(flow.step);
            setResetEmail(flow.email);
            setResetToken("");
            setNewPassword("");
            setServerError("");
        });
        return () => {
            cancelled = true;
        };
    }, [isOpen]);

    // Clear errors when tab changes
    const handleTabChange = (tab: string) => {
        setActiveTab(tab as "login" | "register");
        setRegisterStep(1);
        setValidationErrors([]);
        setServerError("");
    };

    // Validate register form locally
    const validateRegisterForm = (): boolean => {
        const errors: string[] = [];

        if (!registerData.name || registerData.name.length < 2) {
            errors.push("الاسم يجب أن يكون حرفين على الأقل");
        }

        if (!registerData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerData.email)) {
            errors.push("البريد الإلكتروني غير صحيح");
        }

        const strength = checkPasswordStrength(registerData.password);
        if (strength.score < 4) {
            errors.push("كلمة المرور ضعيفة: يجب أن تحتوي على 8 أحرف، حرف كبير، حرف صغير، ورقم");
        }

        if (registerData.password !== registerData.confirmPassword) {
            errors.push("كلمات المرور غير متطابقة");
        }

        if (!registerData.phone || registerData.phone.length < 6) {
            errors.push("رقم الهاتف غير صحيح");
        }

        setValidationErrors(errors);
        return errors.length === 0;
    };

    // تنقّل بين خطوات العرض فقط — التحقق الوحيد يبقى في validateRegisterForm عند الإرسال النهائي
    const goToNextRegisterStep = () => {
        setServerError("");
        setValidationErrors([]);
        setRegisterStep((current) => (current < 4 ? ((current + 1) as 1 | 2 | 3 | 4) : current));
    };

    const goToPreviousRegisterStep = () => {
        setServerError("");
        setValidationErrors([]);
        setRegisterStep((current) => (current > 1 ? ((current - 1) as 1 | 2 | 3 | 4) : current));
    };

    // Validate merchant form locally
    const validateMerchantForm = (): boolean => {
        const errors: string[] = [];

        if (!merchantData.storeName || merchantData.storeName.length < 2) {
            errors.push("اسم المحل يجب أن يكون حرفين على الأقل");
        }

        if (!merchantData.storeType || merchantData.storeType.length < 2) {
            errors.push("نوع المنتجات مطلوب");
        }

        if (!merchantData.fullName || merchantData.fullName.length < 2) {
            errors.push("الاسم الكامل مطلوب");
        }

        if (!merchantData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(merchantData.email)) {
            errors.push("البريد الإلكتروني غير صحيح");
        }

        if (!merchantData.phone || merchantData.phone.length < 6) {
            errors.push("رقم الهاتف غير صحيح");
        }

        if (!merchantData.address || merchantData.address.length < 3) {
            errors.push("عنوان المحل مطلوب");
        }

        if (!merchantData.identityCardImage) {
            errors.push("صورة البطاقة الشخصية مطلوبة");
        }

        const merchantStrength = checkPasswordStrength(merchantData.password);
        if (merchantStrength.score < 4) {
            errors.push("كلمة المرور ضعيفة: يجب أن تحتوي على 8 أحرف، حرف كبير، حرف صغير، ورقم");
        }

        if (merchantData.password !== merchantData.confirmPassword) {
            errors.push("كلمات المرور غير متطابقة");
        }

        setValidationErrors(errors);
        return errors.length === 0;
    };

    // Handle identity card image upload
    const handleIdentityImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploadingIdentity(true);
        try {
            const result = await uploadImage(file);
            if (result.success && result.url) {
                setMerchantData({ ...merchantData, identityCardImage: result.url });
                toast({
                    title: "تم الرفع",
                    description: "تم رفع صورة البطاقة بنجاح",
                });
            } else {
                toast({
                    title: "خطأ",
                    description: result.error || "فشل رفع الصورة",
                    variant: "destructive",
                });
            }
        } catch {
            toast({
                title: "خطأ",
                description: "حدث خطأ أثناء رفع الصورة",
                variant: "destructive",
            });
        } finally {
            setIsUploadingIdentity(false);
        }
    };

    // Handle login
    const handleLogin = async () => {
        setServerError("");

        if (!loginData.email || !loginData.password) {
            setServerError("يرجى ملء جميع الحقول");
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(loginData),
            });

            const data = await response.json();

            if (!response.ok) {
                if (data.needsVerification) {
                    setUserId(data.userId);
                    setStep("verify");
                    toast({
                        title: "تنبيه",
                        description: "يرجى التحقق من بريدك الإلكتروني أولاً",
                    });
                } else {
                    setServerError(data.error || "حدث خطأ");
                }
                return;
            }

            toast({
                title: "مرحباً بك",
                description: "تم تسجيل الدخول بنجاح",
            });

            // A regular login replaces any active demo identity.
            // AUD-1A-04: نفكّ ربط إشعارات هذا الجهاز عن الحساب السابق أولاً،
            // حتى لا يرث الحساب الجديد اشتراكاً مملوكاً لحساب آخر.
            await detachPushFromCurrentSession().catch(() => undefined);
            clearAuthSession();

            // SEC-GUIDE 1: بيانات العرض فقط في localStorage؛ التوكن في كوكي HttpOnly.
            localStorage.setItem("user", JSON.stringify(data.user));
            clearResetFlow();

            onClose();
            window.location.reload();
        } catch {
            setServerError("حدث خطأ في الاتصال");
        } finally {
            setIsLoading(false);
        }
    };

    // Handle register
    const handleRegister = async () => {
        setServerError("");
        setValidationErrors([]);

        // Local validation
        if (!validateRegisterForm()) {
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch("/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: registerData.name,
                    email: registerData.email,
                    password: registerData.password,
                    phone: registerData.phone,
                    address: registerData.address,
                    role: "CUSTOMER",
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setServerError(data.error || "حدث خطأ أثناء إنشاء الحساب");

                // Show additional details if available
                if (data.details && Array.isArray(data.details)) {
                    setValidationErrors(data.details);
                }
                return;
            }

            setUserId(data.userId);
            setStep("verify");
            toast({
                title: "تم إنشاء الحساب",
                description: "يرجى إدخال كود التحقق المرسل لبريدك",
            });

            // ملاحظة أمنية: لا نطبع كود التحقق في الـ console — يُرسل بالبريد فقط.
        } catch {
            setServerError("حدث خطأ في الاتصال");
        } finally {
            setIsLoading(false);
        }
    };

    // Handle merchant registration
    const handleMerchantRegister = async () => {
        setServerError("");
        setValidationErrors([]);

        // Local validation
        if (!validateMerchantForm()) {
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch("/api/merchants/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(merchantData),
            });

            const data = await response.json();

            if (!response.ok) {
                setServerError(data.error || "حدث خطأ أثناء تسجيل التاجر");
                if (data.details && Array.isArray(data.details)) {
                    setValidationErrors(data.details);
                }
                return;
            }

            if (data.requiresVerification) {
                setUserId(data.userId);
                setIsMerchantVerify(true);
                setStep("verify");
                toast({
                    title: "تم إنشاء الحساب",
                    description: "يرجى إدخال كود التحقق المرسل لبريدك",
                });

                // ملاحظة أمنية: لا نطبع كود التحقق في الـ console — يُرسل بالبريد فقط.
            } else {
                toast({
                    title: "تم إرسال الطلب",
                    description: "تم إرسال طلبك بنجاح، سيتم مراجعته من الإدارة",
                });

                onClose();
                setActiveTab("login");
            }
        } catch {
            setServerError("حدث خطأ في الاتصال");
        } finally {
            setIsLoading(false);
        }
    };

    // Handle verification
    const handleVerify = async () => {
        const code = verificationCode.join("");
        if (code.length !== 6) {
            setServerError("يرجى إدخال الكود كاملاً");
            return;
        }

        setIsLoading(true);
        setServerError("");
        try {
            const response = await fetch("/api/auth/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId,
                    code,
                    type: "EMAIL_VERIFICATION",
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setServerError(data.error || "الكود غير صحيح");
                return;
            }

            if (isMerchantVerify) {
                toast({
                    title: "تم التحقق بنجاح",
                    description: "حسابك الآن قيد مراجعة الإدارة، سيتم إشعارك بالبريد عند التفعيل",
                });
                setIsMerchantVerify(false);
                onClose();
                setStep("form");
                setActiveTab("login");
            } else {
                toast({
                    title: "تم التحقق",
                    description: "تم التحقق من بريدك الإلكتروني بنجاح",
                });

                // إبقاء النافذة مفتوحة على تسجيل الدخول مع تعبئة بيانات الحساب الجديد تلقائياً
                setLoginData({ email: registerData.email, password: registerData.password });
                setRegisterStep(1);
                setValidationErrors([]);
                setServerError("");
                setStep("form");
                setActiveTab("login");
            }
        } catch {
            setServerError("حدث خطأ في الاتصال");
        } finally {
            setIsLoading(false);
        }
    };

    // Handle resend code
    const handleResendCode = async () => {
        setIsLoading(true);
        try {
            const response = await fetch("/api/auth/verify", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ userId, type: "EMAIL_VERIFICATION" }),
            });

            const data = await response.json();

            if (!response.ok) {
                setServerError(data.error || "حدث خطأ");
                return;
            }

            toast({
                title: "تم الإرسال",
                description: "تم إرسال كود جديد لبريدك",
            });

            // ملاحظة أمنية: لا نطبع كود التحقق في الـ console — يُرسل بالبريد فقط.
        } catch {
            setServerError("حدث خطأ في الاتصال");
        } finally {
            setIsLoading(false);        }
    };

    // Handle forgot password
    const handleForgotPassword = async () => {
        if (!resetEmail) {
            setServerError("يرجى إدخال البريد الإلكتروني");
            return;
        }

        setIsLoading(true);
        setServerError("");
        try {
            const response = await fetch("/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: resetEmail }),
            });

            const data = await response.json();

            // SEC-037: لا يعيد الخادم أي معرّف — الاستجابة موحّدة للبريد المسجل وغيره.
            if (!response.ok) {
                setServerError(data.error || "حدث خطأ");
                return;
            }

            setResetStep("verify");
            saveResetFlow("verify", resetEmail);
            toast({
                title: "تم الإرسال",
                description: data.message,
            });

            // ملاحظة أمنية: لا نطبع كود إعادة التعيين في الـ console — يُرسل بالبريد فقط.
        } catch {
            setServerError("حدث خطأ");
        } finally {
            setIsLoading(false);
        }
    };

    // Handle reset password — رمز قوي لمرة واحدة من البريد (حقل واحد)
    const handleResetPassword = async () => {
        const token = resetToken.trim();
        if (!/^(?:[A-HJ-NP-Z2-9]{12}|[a-f0-9]{64})$/.test(token)) {
            setServerError("صيغة الكود غير صالحة — تحقق من الكود المرسل بالبريد");
            return;
        }
        if (newPassword.length < 12 || newPassword.length > 128) {
            setServerError("كلمة المرور يجب أن تكون بين 12 و128 محرفاً");
            return;
        }

        setIsLoading(true);
        setServerError("");
        try {
            const response = await fetch("/api/auth/reset-password-token", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    token,
                    newPassword,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setServerError(data.error || "حدث خطأ");
                return;
            }

            setResetStep("success");
            clearResetFlow();
            toast({
                title: "تم",
                description: "تم إعادة تعيين كلمة المرور بنجاح",
            });
        } catch {
            setServerError("حدث خطأ");
        } finally {
            setIsLoading(false);
        }
    };

    // OTP Input handler
    const handleOtpChange = (index: number, value: string) => {
        if (value.length > 1) return;

        const newOtp = [...verificationCode];
        newOtp[index] = value;
        setVerificationCode(newOtp);

        // Auto focus next input
        if (value && index < 5) {
            const nextInput = document.getElementById(`otp-${index + 1}`);
            nextInput?.focus();
        }
    };

    // إغلاق النافذة أثناء الاستعادة يحفظ المرحلة ليُكمل المستخدم عند عودته.
    const handleClose = () => {
        if (showForgotPassword && (resetStep === "email" || resetStep === "verify")) {
            saveResetFlow(resetStep, resetEmail);
        } else {
            clearResetFlow();
        }
        setStep("form");
        setRegisterStep(1);
        setVerificationCode(["", "", "", "", "", ""]);
        setResetToken("");
        setNewPassword("");
        setShowForgotPassword(false);
        setResetStep("email");
        setValidationErrors([]);
        setServerError("");
        setIsMerchantVerify(false);
        onClose();
    };

    // Password strength indicator
    const passwordStrength = checkPasswordStrength(registerData.password);

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-md bg-white/95 backdrop-blur-lg border-[var(--gold)]/20 max-h-[90vh] overflow-y-auto">
                <AnimatePresence mode="wait">
                    {showForgotPassword ? (
                        <motion.div
                            key="forgot"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                        >
                            <DialogHeader>
                                <DialogTitle className="text-xl text-center">
                                    استعادة كلمة المرور
                                </DialogTitle>
                                <DialogDescription className="text-center">
                                    {resetStep === "email" && "أدخلي بريدك الإلكتروني لاستعادة كلمة المرور"}
                                    {resetStep === "verify" && "الصقي الكود المرسل بالبريد وأدخلي كلمة المرور الجديدة"}
                                    {resetStep === "success" && "تم إعادة تعيين كلمة المرور بنجاح"}
                                </DialogDescription>
                            </DialogHeader>

                            {/* Error Alert */}
                            {serverError && (
                                <Alert variant="destructive" className="mt-4">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertDescription>{serverError}</AlertDescription>
                                </Alert>
                            )}

                            <div className="mt-4 space-y-4">
                                {resetStep === "email" && (
                                    <>
                                        <div className="space-y-2">
                                            <Label htmlFor="reset-email">البريد الإلكتروني</Label>
                                            <div className="relative">
                                                <Mail className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="reset-email"
                                                    type="email"
                                                    placeholder="example@email.com"
                                                    autoComplete="email"
                                                    inputMode="email"
                                                    maxLength={255}
                                                    aria-invalid={!!fieldErrorFor("resetEmail")}
                                                    value={resetEmail}
                                                    onChange={(e) => setResetEmail(e.target.value)}
                                                    className="h-11 pr-10"
                                                />
                                            </div>
                                            <FieldError message={fieldErrorFor("resetEmail")} />
                                        </div>
                                        <Button
                                            onClick={handleForgotPassword}
                                            disabled={isLoading}
                                            className="w-full bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                                        >
                                            {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "إرسال"}
                                        </Button>
                                    </>
                                )}

                                {resetStep === "verify" && (
                                    <>
                                        <div className="space-y-2">
                                            <Label htmlFor="reset-token" className="block">كود إعادة التعيين</Label>
                                            <Input
                                                id="reset-token"
                                                type="text"
                                                dir="ltr"
                                                autoComplete="off"
                                                aria-label="رمز إعادة التعيين المرسل بالبريد"
                                                aria-invalid={!!serverError}
                                                maxLength={64}
                                                placeholder="كود من 12 محرفاً"
                                                value={resetToken}
                                                onChange={(e) => setResetToken(e.target.value.trim())}
                                                className="h-11 border-[var(--gold)]/30 font-mono text-xs transition-colors focus:border-[var(--gold)] motion-reduce:transition-none"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="reset-new-password">كلمة المرور الجديدة</Label>
                                            <div className="relative">
                                                <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="reset-new-password"
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder="••••••••"
                                                    autoComplete="new-password"
                                                    maxLength={128}
                                                    aria-invalid={!!fieldErrorFor("newPassword")}
                                                    value={newPassword}
                                                    onChange={(e) => setNewPassword(e.target.value)}
                                                    className="h-11 pr-10 pl-11"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                    onClick={() => setShowPassword((value) => !value)}
                                                    className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                                >
                                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                </Button>
                                            </div>
                                            <FieldError message={fieldErrorFor("newPassword")} />
                                        </div>
                                        <Button
                                            onClick={handleResetPassword}
                                            disabled={isLoading}
                                            className="w-full bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                                        >
                                            {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "تأكيد"}
                                        </Button>
                                    </>
                                )}

                                {resetStep === "success" && (
                                    <div className="text-center py-6">
                                        <CheckCircle className="w-16 h-16 mx-auto text-green-500 mb-4" />
                                        <p className="text-gray-600">يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة</p>
                                        <Button
                                            onClick={() => {
                                                setShowForgotPassword(false);
                                                setResetStep("email");
                                            }}
                                            className="mt-4 bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                                        >
                                            تسجيل الدخول
                                        </Button>
                                    </div>
                                )}

                                {resetStep !== "success" && (
                                    <Button
                                        variant="ghost"
                                        onClick={() => {
                                            setShowForgotPassword(false);
                                            setResetStep("email");
                                            setServerError("");
                                        }}
                                        className="w-full"
                                    >
                                        <ArrowLeft className="h-4 w-4 ml-2" />
                                        العودة لتسجيل الدخول
                                    </Button>
                                )}
                            </div>
                        </motion.div>
                    ) : step === "verify" ? (
                        <motion.div
                            key="verify"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                        >
                            <DialogHeader>
                                <DialogTitle className="text-xl text-center">
                                    تحقق من بريدك
                                </DialogTitle>
                                <DialogDescription className="text-center">
                                    أدخلي الكود المكون من 6 أرقام المرسل لبريدك الإلكتروني
                                </DialogDescription>
                            </DialogHeader>

                            {/* Error Alert */}
                            {serverError && (
                                <Alert variant="destructive" className="mt-4">
                                    <AlertCircle className="h-4 w-4" />
                                    <AlertDescription>{serverError}</AlertDescription>
                                </Alert>
                            )}

                            <div className="mt-4 space-y-4">
                                <div className="space-y-2">
                                    <Label className="text-center block">كود التحقق</Label>
                                    <div className="flex gap-2 justify-center" dir="ltr">
                                        {verificationCode.map((digit, index) => (
                                            <Input
                                                key={index}
                                                id={`otp-${index}`}
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete={index === 0 ? "one-time-code" : "off"}
                                                aria-label={`رقم التحقق ${index + 1}`}
                                                aria-invalid={!!serverError}
                                                maxLength={1}
                                                value={digit}
                                                onChange={(e) => handleOtpChange(index, e.target.value)}
                                                className="h-12 w-12 border-[var(--gold)]/30 text-center text-xl font-bold transition-colors focus:border-[var(--gold)] motion-reduce:transition-none"
                                            />
                                        ))}
                                    </div>
                                </div>

                                <Button
                                    onClick={handleVerify}
                                    disabled={isLoading}
                                    className="w-full bg-[var(--gold)] hover:bg-[var(--gold-dark)]"
                                >
                                    {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "تحقق"}
                                </Button>

                                <Button
                                    variant="ghost"
                                    onClick={handleResendCode}
                                    disabled={isLoading}
                                    className="w-full text-[var(--gold)]"
                                >
                                    لم يصلك الكود؟ إعادة الإرسال
                                </Button>
                            </div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="auth"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                        >
                            <Tabs value={activeTab} onValueChange={handleTabChange}>
                                <TabsList className={`grid w-full mb-4 ${MERCHANT_ROLE_FROZEN ? "grid-cols-2" : "grid-cols-3"}`}>
                                    <TabsTrigger value="login">تسجيل الدخول</TabsTrigger>
                                    <TabsTrigger value="register">حساب جديد</TabsTrigger>
                                    {!MERCHANT_ROLE_FROZEN && (
                                        <TabsTrigger value="merchant">تسجيل تاجر</TabsTrigger>
                                    )}
                                </TabsList>

                                {/* Server Error Alert */}
                                {serverError && (
                                    <Alert variant="destructive" className="mb-4">
                                        <AlertCircle className="h-4 w-4" />
                                        <AlertDescription>{serverError}</AlertDescription>
                                    </Alert>
                                )}

                                {/* Validation Errors */}
                                {validationErrors.length > 0 && (
                                    <Alert className="mb-4 border-yellow-500 bg-yellow-50">
                                        <AlertCircle className="h-4 w-4 text-yellow-600" />
                                        <AlertDescription className="text-yellow-800">
                                            <ul className="list-disc list-inside space-y-1">
                                                {validationErrors.map((error, index) => (
                                                    <li key={index}>{error}</li>
                                                ))}
                                            </ul>
                                        </AlertDescription>
                                    </Alert>
                                )}

                                {/* Login Tab */}
                                <TabsContent value="login" className="space-y-4">
                                    <GoogleAuthButton />
                                    <AuthDivider />

                                    <div className="space-y-2">
                                        <Label htmlFor="login-email">البريد الإلكتروني</Label>
                                        <div className="relative">
                                            <Mail className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                            <Input
                                                id="login-email"
                                                type="email"
                                                placeholder="example@email.com"
                                                autoComplete="email"
                                                inputMode="email"
                                                maxLength={255}
                                                aria-invalid={!!fieldErrorFor("email")}
                                                value={loginData.email}
                                                onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                                                className="h-11 pr-10"
                                            />
                                        </div>
                                        <FieldError message={fieldErrorFor("email")} />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="login-password">كلمة المرور</Label>
                                        <div className="relative">
                                            <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                            <Input
                                                id="login-password"
                                                type={showPassword ? "text" : "password"}
                                                placeholder="••••••••"
                                                autoComplete="current-password"
                                                maxLength={128}
                                                aria-invalid={!!fieldErrorFor("password")}
                                                value={loginData.password}
                                                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                                                className="h-11 pr-10 pl-11"
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                onClick={() => setShowPassword((value) => !value)}
                                                className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                            >
                                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                            </Button>
                                        </div>
                                        <FieldError message={fieldErrorFor("password")} />
                                    </div>

                                    <Button
                                        onClick={handleLogin}
                                        disabled={isLoading}
                                        className="w-full bg-gradient-to-r from-[var(--gold-light)] to-[var(--gold)] hover:from-[var(--gold)] hover:to-[var(--gold-dark)]"
                                    >
                                        {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "تسجيل الدخول"}
                                    </Button>

                                    <Button
                                        variant="link"
                                        onClick={() => {
                                            setShowForgotPassword(true);
                                            saveResetFlow("email", resetEmail);
                                            setServerError("");
                                        }}
                                        className="w-full text-[var(--gold-dark)]"
                                    >
                                        نسيت كلمة المرور؟
                                    </Button>
                                </TabsContent>

                                {/* Register Tab */}
                                <TabsContent value="register" className="space-y-3">
                                    <AnimatePresence mode="wait" initial={false}>
                                        {registerStep === 1 ? (
                                            <motion.div
                                                key="register-step-1"
                                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
                                                transition={{ duration: prefersReducedMotion ? 0.15 : 0.25, ease: "easeOut" }}
                                                className="space-y-3"
                                            >
                                                <RegisterProgress step={1} />
                                                <GoogleAuthButton />
                                                <AuthDivider />
                                                <RegisterStepHeader
                                                    icon={<Mail className="h-4 w-4" />}
                                                    title="لنبدأ ببريدك الإلكتروني"
                                                    description="سنستخدمه لإرسال كود التحقق وتأكيد حسابك."
                                                />
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-email">البريد الإلكتروني *</Label>
                                                    <div className="relative">
                                                        <Mail className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-email"
                                                            type="email"
                                                            placeholder="example@email.com"
                                                            autoComplete="email"
                                                            inputMode="email"
                                                            maxLength={255}
                                                            aria-invalid={!!fieldErrorFor("email")}
                                                            value={registerData.email}
                                                            onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                                                            className="h-11 pr-10"
                                                        />
                                                    </div>
                                                    <FieldError message={fieldErrorFor("email")} />
                                                </div>
                                                <RegisterNavButtons showBack={false} isLoading={isLoading} onBack={goToPreviousRegisterStep} onSubmit={goToNextRegisterStep} />
                                            </motion.div>
                                        ) : registerStep === 2 ? (
                                            <motion.div
                                                key="register-step-2"
                                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
                                                transition={{ duration: prefersReducedMotion ? 0.15 : 0.25, ease: "easeOut" }}
                                                className="space-y-3"
                                            >
                                                <RegisterProgress step={2} />
                                                <RegisterStepHeader
                                                    icon={<User className="h-4 w-4" />}
                                                    title="عرّفنا بنفسك"
                                                    description="اسمك ورقم جوالك يبقيان مرتبطين بحسابك."
                                                />
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-name">الاسم الكامل *</Label>
                                                    <div className="relative">
                                                        <User className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-name"
                                                            type="text"
                                                            placeholder="الاسم الكامل"
                                                            autoComplete="name"
                                                            maxLength={100}
                                                            aria-invalid={!!fieldErrorFor("name")}
                                                            value={registerData.name}
                                                            onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })}
                                                            className="h-11 pr-10"
                                                        />
                                                    </div>
                                                    <FieldError message={fieldErrorFor("name")} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-phone">رقم الهاتف *</Label>
                                                    <div className="relative">
                                                        <Phone className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-phone"
                                                            type="tel"
                                                            placeholder="+967XXXXXXXXX أو 05XXXXXXXX"
                                                            autoComplete="tel"
                                                            inputMode="tel"
                                                            maxLength={20}
                                                            aria-invalid={!!fieldErrorFor("phone")}
                                                            value={registerData.phone}
                                                            onChange={(e) => setRegisterData({ ...registerData, phone: e.target.value })}
                                                            className="h-11 pr-10"
                                                        />
                                                    </div>
                                                    <FieldError message={fieldErrorFor("phone")} />
                                                    <p className="text-xs text-[var(--muted-foreground)]">
                                                        مثال: +967712345678 (يمني) أو 0512345678 (سعودي)
                                                    </p>
                                                </div>
                                                <RegisterNavButtons isLoading={isLoading} onBack={goToPreviousRegisterStep} onSubmit={goToNextRegisterStep} />
                                            </motion.div>
                                        ) : registerStep === 3 ? (
                                            <motion.div
                                                key="register-step-3"
                                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
                                                transition={{ duration: prefersReducedMotion ? 0.15 : 0.25, ease: "easeOut" }}
                                                className="space-y-3"
                                            >
                                                <RegisterProgress step={3} />
                                                <RegisterStepHeader
                                                    icon={<Lock className="h-4 w-4" />}
                                                    title="احمِ حسابك"
                                                    description="اختر كلمة مرور قوية لا يستخدمها أحد غيرك."
                                                />
                                                <Alert className="border-[var(--gold)]/20 bg-[var(--gold-light)]/10">
                                                    <Info className="h-4 w-4 text-[var(--gold-dark)]" />
                                                    <AlertDescription className="text-xs text-[var(--foreground)]">
                                                        كلمة المرور يجب أن تحتوي على: 8 أحرف، حرف كبير، حرف صغير، ورقم
                                                    </AlertDescription>
                                                </Alert>
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-password">كلمة المرور *</Label>
                                                    <div className="relative">
                                                        <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-password"
                                                            type={showPassword ? "text" : "password"}
                                                            placeholder="••••••••"
                                                            autoComplete="new-password"
                                                            maxLength={128}
                                                            aria-invalid={!!fieldErrorFor("password")}
                                                            value={registerData.password}
                                                            onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                                                            className="h-11 pr-10 pl-11"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                            onClick={() => setShowPassword((value) => !value)}
                                                            className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                                        >
                                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                        </Button>
                                                    </div>
                                                    <FieldError message={fieldErrorFor("password")} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-confirm">تأكيد كلمة المرور *</Label>
                                                    <div className="relative">
                                                        <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-confirm"
                                                            type={showPassword ? "text" : "password"}
                                                            placeholder="••••••••"
                                                            autoComplete="new-password"
                                                            maxLength={128}
                                                            aria-invalid={!!fieldErrorFor("confirmPassword")}
                                                            value={registerData.confirmPassword}
                                                            onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })}
                                                            className="h-11 pr-10 pl-11"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                            onClick={() => setShowPassword((value) => !value)}
                                                            className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                                        >
                                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                        </Button>
                                                    </div>
                                                    <FieldError message={fieldErrorFor("confirmPassword")} />
                                                </div>
                                                {registerData.password && (
                                                    <div className="rounded-lg border border-[var(--gold)]/15 bg-[var(--muted)]/50 p-3">
                                                        <div className="mb-2 flex gap-1">
                                                            {[1, 2, 3, 4, 5].map((level) => (
                                                                <div
                                                                    key={level}
                                                                    className={`h-1 flex-1 rounded-full ${passwordStrength.score >= level
                                                                        ? passwordStrength.score <= 2
                                                                            ? "bg-red-500"
                                                                            : passwordStrength.score <= 3
                                                                                ? "bg-yellow-500"
                                                                                : "bg-green-500"
                                                                        : "bg-[var(--muted)]"
                                                                        }`}
                                                                />
                                                            ))}
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-1 text-xs">
                                                            {passwordStrength.checks.map((check, index) => (
                                                                <div
                                                                    key={index}
                                                                    className={`flex items-center gap-1 ${check.passed ? "text-green-600" : "text-[var(--muted-foreground)]"
                                                                        }`}
                                                                >
                                                                    {check.passed ? (
                                                                        <CheckCircle className="h-3 w-3" />
                                                                    ) : (
                                                                        <XCircle className="h-3 w-3" />
                                                                    )}
                                                                    {check.label}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                                <RegisterNavButtons isLoading={isLoading} onBack={goToPreviousRegisterStep} onSubmit={goToNextRegisterStep} />
                                            </motion.div>
                                        ) : (
                                            <motion.div
                                                key="register-step-4"
                                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
                                                transition={{ duration: prefersReducedMotion ? 0.15 : 0.25, ease: "easeOut" }}
                                                className="space-y-3"
                                            >
                                                <RegisterProgress step={4} />
                                                <RegisterStepHeader
                                                    icon={<MapPin className="h-4 w-4" />}
                                                    title="آخر خطوة"
                                                    description="أضف عنوانك إن أحببت، ثم راجع بياناتك قبل الإنشاء."
                                                />
                                                <div className="space-y-2">
                                                    <Label htmlFor="register-address">العنوان (اختياري)</Label>
                                                    <div className="relative">
                                                        <MapPin className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                        <Input
                                                            id="register-address"
                                                            type="text"
                                                            placeholder="المدينة، الحي"
                                                            autoComplete="street-address"
                                                            maxLength={500}
                                                            aria-invalid={!!fieldErrorFor("address")}
                                                            value={registerData.address}
                                                            onChange={(e) => setRegisterData({ ...registerData, address: e.target.value })}
                                                            className="h-11 pr-10"
                                                        />
                                                    </div>
                                                    <FieldError message={fieldErrorFor("address")} />
                                                </div>
                                                <div className="rounded-xl border border-[var(--gold)]/15 bg-[var(--muted)]/40 p-3 text-xs">
                                                    <p className="mb-2 font-semibold text-[var(--foreground)]">ملخص بياناتك</p>
                                                    <div className="space-y-1 text-[var(--muted-foreground)]">
                                                        <p>الاسم: <span className="text-[var(--foreground)]">{registerData.name || "—"}</span></p>
                                                        <p>البريد: <span dir="ltr" className="text-[var(--foreground)]">{registerData.email || "—"}</span></p>
                                                        <p>الهاتف: <span dir="ltr" className="text-[var(--foreground)]">{registerData.phone || "—"}</span></p>
                                                    </div>
                                                </div>
                                                <RegisterNavButtons isFinal isLoading={isLoading} onBack={goToPreviousRegisterStep} onSubmit={handleRegister} />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </TabsContent>

                                {/* Merchant Tab */}
                                <TabsContent value="merchant" className="space-y-3">
                                    <Alert className="border-[var(--gold)]/20 bg-[var(--gold-light)]/10">
                                        <Info className="h-4 w-4 text-[var(--gold-dark)]" />
                                        <AlertDescription className="text-xs text-[var(--foreground)]">
                                            بعد إرسال الطلب، سيتم مراجعته من الإدارة خلال 24-48 ساعة
                                        </AlertDescription>
                                    </Alert>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label htmlFor="merchant-store-name">اسم المحل *</Label>
                                            <div className="relative">
                                                <Store className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="merchant-store-name"
                                                    type="text"
                                                    placeholder="اسم المحل"
                                                    maxLength={100}
                                                    aria-invalid={!!fieldErrorFor("storeName")}
                                                    value={merchantData.storeName}
                                                    onChange={(e) => setMerchantData({ ...merchantData, storeName: e.target.value })}
                                                    className="h-11 pr-10"
                                                />
                                            </div>
                                            <FieldError message={fieldErrorFor("storeName")} />
                                        </div>

                                        <div className="space-y-2">
                                            <Label>نوع المنتجات *</Label>
                                            <Input
                                                type="text"
                                                placeholder="مثال: ملابس، عطور، إكسسوارات"
                                                value={merchantData.storeType}
                                                onChange={(e) => setMerchantData({ ...merchantData, storeType: e.target.value })}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label htmlFor="merchant-full-name">الاسم الكامل *</Label>
                                            <div className="relative">
                                                <User className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="merchant-full-name"
                                                    type="text"
                                                    placeholder="الاسم الكامل"
                                                    autoComplete="name"
                                                    maxLength={100}
                                                    aria-invalid={!!fieldErrorFor("fullName")}
                                                    value={merchantData.fullName}
                                                    onChange={(e) => setMerchantData({ ...merchantData, fullName: e.target.value })}
                                                    className="h-11 pr-10"
                                                />
                                            </div>
                                            <FieldError message={fieldErrorFor("fullName")} />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="merchant-phone">رقم الهاتف *</Label>
                                            <div className="relative">
                                                <Phone className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="merchant-phone"
                                                    type="tel"
                                                    placeholder="+967XXXXXXXXX"
                                                    autoComplete="tel"
                                                    inputMode="tel"
                                                    maxLength={20}
                                                    aria-invalid={!!fieldErrorFor("phone")}
                                                    value={merchantData.phone}
                                                    onChange={(e) => setMerchantData({ ...merchantData, phone: e.target.value })}
                                                    className="h-11 pr-10"
                                                />
                                            </div>
                                            <FieldError message={fieldErrorFor("phone")} />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="merchant-email">البريد الإلكتروني *</Label>
                                        <div className="relative">
                                            <Mail className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                            <Input
                                                id="merchant-email"
                                                type="email"
                                                placeholder="merchant@email.com"
                                                autoComplete="email"
                                                inputMode="email"
                                                maxLength={255}
                                                aria-invalid={!!fieldErrorFor("email")}
                                                value={merchantData.email}
                                                onChange={(e) => setMerchantData({ ...merchantData, email: e.target.value })}
                                                className="h-11 pr-10"
                                            />
                                        </div>
                                        <FieldError message={fieldErrorFor("email")} />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="merchant-address">عنوان المحل *</Label>
                                        <div className="relative">
                                            <MapPin className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                            <Input
                                                id="merchant-address"
                                                type="text"
                                                placeholder="المدينة، الحي، اسم الشارع"
                                                autoComplete="street-address"
                                                maxLength={500}
                                                aria-invalid={!!fieldErrorFor("address")}
                                                value={merchantData.address}
                                                onChange={(e) => setMerchantData({ ...merchantData, address: e.target.value })}
                                                className="h-11 pr-10"
                                            />
                                        </div>
                                        <FieldError message={fieldErrorFor("address")} />
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label htmlFor="merchant-password">كلمة المرور *</Label>
                                            <div className="relative">
                                                <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="merchant-password"
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder="••••••••"
                                                    autoComplete="new-password"
                                                    maxLength={128}
                                                    aria-invalid={!!fieldErrorFor("password")}
                                                    value={merchantData.password}
                                                    onChange={(e) => setMerchantData({ ...merchantData, password: e.target.value })}
                                                    className="h-11 pr-10 pl-11"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                    onClick={() => setShowPassword((value) => !value)}
                                                    className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                                >
                                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                </Button>
                                            </div>
                                            <FieldError message={fieldErrorFor("password")} />
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="merchant-confirm">تأكيد كلمة المرور *</Label>
                                            <div className="relative">
                                                <Lock className="absolute right-3 top-3 h-5 w-5 text-[var(--muted-foreground)]" />
                                                <Input
                                                    id="merchant-confirm"
                                                    type={showPassword ? "text" : "password"}
                                                    placeholder="••••••••"
                                                    autoComplete="new-password"
                                                    maxLength={128}
                                                    aria-invalid={!!fieldErrorFor("confirmPassword")}
                                                    value={merchantData.confirmPassword}
                                                    onChange={(e) => setMerchantData({ ...merchantData, confirmPassword: e.target.value })}
                                                    className="h-11 pr-10 pl-11"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                                                    onClick={() => setShowPassword((value) => !value)}
                                                    className="absolute left-0.5 top-0.5 h-10 w-10 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] motion-reduce:transition-none"
                                                >
                                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                                </Button>
                                            </div>
                                            <FieldError message={fieldErrorFor("confirmPassword")} />
                                        </div>
                                    </div>

                                    {/* Merchant Password Strength Indicator */}
                                    {merchantData.password && (
                                        <div className="p-3 bg-gray-50 rounded-lg">
                                            <div className="flex gap-1 mb-2">
                                                {[1, 2, 3, 4, 5].map((level) => (
                                                    <div
                                                        key={level}
                                                        className={`h-1 flex-1 rounded-full ${checkPasswordStrength(merchantData.password).score >= level
                                                            ? checkPasswordStrength(merchantData.password).score <= 2
                                                                ? "bg-red-500"
                                                                : checkPasswordStrength(merchantData.password).score <= 3
                                                                    ? "bg-yellow-500"
                                                                    : "bg-green-500"
                                                            : "bg-gray-200"
                                                            }`}
                                                    />
                                                ))}
                                            </div>
                                            <div className="grid grid-cols-2 gap-1 text-xs">
                                                {checkPasswordStrength(merchantData.password).checks.map((check, index) => (
                                                    <div
                                                        key={index}
                                                        className={`flex items-center gap-1 ${check.passed ? "text-green-600" : "text-gray-400"
                                                            }`}
                                                    >
                                                        {check.passed ? (
                                                            <CheckCircle className="h-3 w-3" />
                                                        ) : (
                                                            <XCircle className="h-3 w-3" />
                                                        )}
                                                        {check.label}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Identity Card Image Upload */}
                                    <div className="space-y-2">
                                        <Label>صورة البطاقة الشخصية *</Label>

                                        {/* Image Preview */}
                                        {merchantData.identityCardImage && (
                                            <div className="relative aspect-video rounded-lg overflow-hidden bg-gray-100 border mb-2">
                                                <OptimizedImage
                                                    src={merchantData.identityCardImage}
                                                    alt="صورة البطاقة"
                                                    fill
                                                    sizes="(max-width: 767px) 90vw, 480px"
                                                    className="object-contain"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="destructive"
                                                    size="sm"
                                                    className="absolute top-2 left-2"
                                                    onClick={() => setMerchantData({ ...merchantData, identityCardImage: "" })}
                                                >
                                                    <XCircle className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        )}

                                        {/* Upload Buttons */}
                                        <div className="flex gap-2">
                                            {/* Camera Button */}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                capture="environment"
                                                id="identity-camera"
                                                className="hidden"
                                                onChange={handleIdentityImageUpload}
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                className="flex-1"
                                                disabled={isUploadingIdentity}
                                                onClick={() => document.getElementById('identity-camera')?.click()}
                                            >
                                                {isUploadingIdentity ? (
                                                    <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                                ) : (
                                                    <svg className="h-4 w-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                                                    </svg>
                                                )}
                                                كاميرا
                                            </Button>

                                            {/* Gallery Button */}
                                            <input
                                                type="file"
                                                accept="image/*"
                                                id="identity-gallery"
                                                className="hidden"
                                                onChange={handleIdentityImageUpload}
                                            />
                                            <Button
                                                type="button"
                                                variant="outline"
                                                className="flex-1"
                                                disabled={isUploadingIdentity}
                                                onClick={() => document.getElementById('identity-gallery')?.click()}
                                            >
                                                {isUploadingIdentity ? (
                                                    <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                                ) : (
                                                    <Upload className="h-4 w-4 ml-2" />
                                                )}
                                                معرض الصور
                                            </Button>
                                        </div>

                                        <p className="text-xs text-gray-500">
                                            التقط صورة من الكاميرا أو اختر من معرض الصور (JPEG, PNG, WebP - حتى 5MB)
                                        </p>
                                    </div>

                                    <div className="border-t pt-3 mt-3">
                                        <p className="text-sm font-medium mb-2 flex items-center gap-2">
                                            <CreditCard className="h-4 w-4" />
                                            بيانات الدفع (اختياري)
                                        </p>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div className="space-y-2">
                                                <Label>محفظة جيب</Label>
                                                <Input
                                                    type="text"
                                                    placeholder="رقم المحفظة"
                                                    value={merchantData.jeibWallet}
                                                    onChange={(e) => setMerchantData({ ...merchantData, jeibWallet: e.target.value })}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>محفظة كاش</Label>
                                                <Input
                                                    type="text"
                                                    placeholder="رقم المحفظة"
                                                    value={merchantData.kashWallet}
                                                    onChange={(e) => setMerchantData({ ...merchantData, kashWallet: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div className="space-y-2">
                                                <Label>محفظة جوالي</Label>
                                                <Input
                                                    type="text"
                                                    placeholder="رقم المحفظة"
                                                    value={merchantData.jawaliWallet}
                                                    onChange={(e) => setMerchantData({ ...merchantData, jawaliWallet: e.target.value })}
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <Label>معلومات الحوالة</Label>
                                                <Input
                                                    type="text"
                                                    placeholder="رقم الحساب البنكي"
                                                    value={merchantData.transferInfo}
                                                    onChange={(e) => setMerchantData({ ...merchantData, transferInfo: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <Button
                                        onClick={handleMerchantRegister}
                                        disabled={isLoading}
                                        className="h-11 w-full bg-gradient-to-r from-[var(--gold-light)] to-[var(--gold)] transition-transform hover:from-[var(--gold)] hover:to-[var(--gold-dark)] active:scale-[0.96]"
                                    >
                                        {isLoading ? <Loader2 className="animate-spin h-5 w-5" /> : "إرسال طلب التسجيل"}
                                    </Button>
                                </TabsContent>
                            </Tabs>
                        </motion.div>
                    )}
                </AnimatePresence>
            </DialogContent>
        </Dialog>
    );
}