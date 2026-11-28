"use client";
import { readAnyUser } from "@/lib/client-session";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { useRouter } from "next/navigation";
import { Trash2, ExternalLink } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

/**
 * بيانات الإشعار قد تكون نصاً JSON (من API) أو كائلاً (من بث Socket.io) أو null.
 * تحويل آمن يمنع JSON.parse من رمي استثناء وإسقاط الصفحة بالكامل.
 */
function parseNotificationData(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === "object") return value as Record<string, any>;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function NotificationBell({ userId }: { userId: string }) {
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const router = useRouter();

  // دالة حذف التقييم مباشرة من سجل الإشعارات
  const handleDeleteReview = async (
    e: React.MouseEvent,
    reviewId: string,
    notificationId: string,
  ) => {
    e.stopPropagation(); // يمنع فتح صفحة المنتج عند الضغط على زر الحذف

    const confirmed = await confirm({
      title: "تأكيد حذف التقييم",
      description: "سيختفي هذا التقييم من الموقع نهائياً.",
      confirmText: "حذف التقييم",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      // SEC-029: المصادقة عبر كوكي HttpOnly (credentials: include) — لا توكن محلي.
      const res = await fetch(`/api/reviews`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reviewId }), // إرسال المعرف داخل الـ Body
      });

      if (res.ok) {
        toast.success("تم الحذف", "تمت إزالة التقييم المسيء بنجاح.");

        // تحديث القائمة فوراً لحذف الإشعار من القائمة أمامك
        setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      } else {
        const err = await res.json();
        toast.error("خطأ");
      }
    } catch (err) {
      toast.error("خطأ", "تعذر الاتصال بالسيرفر");
    }
  };

  // 1. وظيفة لجلب الإشعارات القديمة من Supabase (عبر الـ API الذي أنشأته أنت)
  const fetchNotifications = async () => {
    try {
      // SEC-029: لا يوجد توكن في المتصفح — الكوكي HttpOnly يُرسل تلقائياً.
      // نتحقق فقط من وجود مستخدم محلي حتى لا نطلب API أثناء زيارة زائر.
      if (!readAnyUser()) return;

      const res = await fetch("/api/notifications", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setNotifications(data);
        setUnreadCount(data.filter((n: any) => !n.isRead).length);
      }
    } catch (error) {
      console.error("فشل في جلب الإشعارات");
    }
  };

  useEffect(() => {
    fetchNotifications();

    // 1) الربط اللحظي الداخلي (Socket.io): إشعار جديد يصل فوراً
    const unsubscribe = subscribeToChannel(
      CHANNELS.user(userId),
      "user:notification",
      (data: any) => {
        // توحيد شكل الإشعار القادم من Socket مع شكل إشعار الـ API:
        // data يُخزَّن كنص JSON، لذا نُسلسل الكائن هنا حتى لا يفشل JSON.parse لاحقاً.
        const normalized = {
          id: data?.id || `live-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          title: data?.title || "إشعار جديد",
          message: data?.message || "",
          type: data?.type || "ORDER_NEW",
          data: data?.data ? JSON.stringify(data.data) : null,
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        setNotifications((prev) => [normalized, ...prev]);
        setUnreadCount((prev) => prev + 1);

        toast.info(normalized.title);
      },
    );

    // 2) حدث عام من المستمع اللحظي في التخطيط ⇒ تحديث فوري للجرس
    //    (يعمل لكل الأدوار وكل الصفحات لأنه مُركّب في RootLayout).
    const onGlobalNotification = () => { void fetchNotifications(); };
    window.addEventListener("zeina:notification", onGlobalNotification);

    // 3) شبكة أمان: فحص كل 15 ثانية بدل 60 لتقليل زمن التأخير إن تعذّرSocket
    const poll = setInterval(fetchNotifications, 15_000);

    // 4) العودة للصفحة أو تركيز النافذة ⇒ جلب فوري بدل انتظار المؤقّت
    const onFocus = () => { void fetchNotifications(); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void fetchNotifications();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      unsubscribe();
      window.removeEventListener("zeina:notification", onGlobalNotification);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(poll);
    };
  }, [userId]);

  return (
    <DropdownMenu
      onOpenChange={async (open) => {
        if (open && unreadCount > 0) {
          setUnreadCount(0);
          if (readAnyUser()) {
            await fetch("/api/notifications", {
              method: "PATCH",
              credentials: "include",
            });
          }
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="الإشعارات"
          title="الإشعارات"
          className="relative shrink-0 rounded-full hover:bg-[var(--z-bg)] h-11 w-11 p-0 [&_svg]:h-[18px] [&_svg]:w-[18px]"
        >
          <Bell
            className="text-[var(--z-gold-ink)]"
            style={{ width: 18, height: 18 }}
            strokeWidth={2.2}
          />

          {/* الدائرة الحمراء الصغيرة للرقم */}
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center bg-[var(--z-danger)] text-[var(--z-on-danger)] text-[10px] rounded-full border-2 border-[var(--z-surface)] shadow-sm font-bold" aria-label={`${unreadCount} إشعارات غير مقروءة`}>
              {unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))] max-h-[min(28rem,calc(100dvh-6rem))] overflow-hidden bg-[var(--z-surface)] shadow-2xl border-t-4 border-[var(--z-accent)] rounded-xl z-[60]"
      >
        <DropdownMenuLabel className="text-right font-bold text-[var(--z-primary)] py-3">
          الإشعارات
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <div className="max-h-[350px] overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--z-text-subtle)]">
              لا توجد إشعارات حالياً
            </div>
          ) : (
            notifications.map((n, i) => {
              // فك تشفير البيانات (productId و reviewId) التي أرسلها السيرفر
              const extraData = parseNotificationData(n.data);

              return (
                <DropdownMenuItem
                  key={i}
                  // عند الضغط على الإشعار، يتم نقلك لصفحة المنتج فوراً
                  onClick={() => {
                    // التوجيه الذكي حسب نوع الإشعار
                    if (n.type === "NEW_MESSAGE" && extraData.conversationId) {
                      // 1. توجيه الرابط (يضيف رقم المحادثة في الرابط لتلتقطه واجهة الدردشة)
                      router.push(`/?chat=${extraData.conversationId}`);

                      // 2. إطلاق حدث برمجي (يفيد في فتح صندوق الرسائل فوراً إذا كان المستخدم في نفس الصفحة)
                      window.dispatchEvent(
                        new CustomEvent("open-chat", {
                          detail: extraData.conversationId,
                        }),
                      );
                    }
                    // إذا كان الإشعار يخص منتج (مثل تقييم أو استفسار)
                    else if (extraData.productId) {
                      router.push(`/products/${extraData.productId}`);
                    }
                  }}
                  className="flex items-center justify-between gap-2 min-h-11 p-3 border-b last:border-0 hover:bg-[var(--z-bg)] transition-colors cursor-pointer group" aria-label={`${n.title}: ${n.message}`}
                >
                  <div className="flex flex-col items-start text-right flex-1 ml-2">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-sm text-[var(--z-primary)]">
                        {n.title}
                      </span>
                      {extraData.productId && (
                        <ExternalLink className="h-3 w-3 text-[var(--z-text-subtle)] opacity-70 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                    <span className="text-xs text-[var(--z-text-muted)] mt-1 leading-relaxed">
                      {n.message}
                    </span>
                  </div>

                  {/* زر الحذف الأحمر: يظهر فقط إذا كان نوع الإشعار "تقييم جديد" ولديه معرف تقييم */}
                  {n.type === "NEW_RATING" && extraData.reviewId && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-[var(--z-danger)] hover:text-[var(--z-danger)] bg-[var(--z-danger-soft)] hover:bg-[var(--z-danger-soft)] rounded-full flex-shrink-0 transition-all ml-2"
                      onClick={(e) =>
                        handleDeleteReview(e, extraData.reviewId, n.id)
                      }
                      title="حذف التقييم نهائياً"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </DropdownMenuItem>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
