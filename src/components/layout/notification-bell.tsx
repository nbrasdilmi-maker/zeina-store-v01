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

    // 3) شبكة أمان: فحص كل 60 ثانية — التحديث الفوري يأتي من Socket/الأحداث،
    //    والفحص الأقل يمنع استنزاف حصة القراءة دون فقدان استجابة.
    const poll = setInterval(fetchNotifications, 60_000);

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
        sideOffset={10}
        collisionPadding={12}
        className="flex max-h-[min(34rem,calc(100dvh-5rem))] w-[min(22rem,calc(100dvw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-0 shadow-[var(--z-shadow-xl)]"
      >
        <DropdownMenuLabel className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--z-border)] px-4 py-3 text-right">
          <span className="text-sm font-bold text-[var(--z-primary)]">
            الإشعارات
          </span>
          {notifications.length > 0 && (
            <span className="rounded-full bg-[var(--z-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--z-accent-strong)]">
              {new Intl.NumberFormat("ar-YE").format(notifications.length)}
            </span>
          )}
        </DropdownMenuLabel>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--z-surface-muted)] text-[var(--z-text-subtle)]">
                <Bell className="h-5 w-5" />
              </span>
              <p className="text-sm font-bold text-[var(--z-text)]">
                لا توجد إشعارات
              </p>
              <p className="text-xs leading-relaxed text-[var(--z-text-subtle)]">
                ستظهر هنا إشعارات طلباتك ورسائلك الجديدة.
              </p>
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
                  className="group flex min-h-14 cursor-pointer items-start justify-between gap-2 border-b border-[var(--z-border)]/60 p-3.5 last:border-0 transition-colors hover:bg-[var(--z-surface-muted)] focus:bg-[var(--z-surface-muted)]"
                  aria-label={`${n.title}: ${n.message}`}
                >
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1 text-right">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[var(--z-primary)]">
                        {n.title}
                      </span>
                      {extraData.productId && (
                        <ExternalLink className="h-3 w-3 shrink-0 text-[var(--z-text-subtle)] opacity-70 transition-opacity group-hover:opacity-100" />
                      )}
                    </div>
                    <span className="line-clamp-2 text-xs leading-relaxed text-[var(--z-text-muted)]">
                      {n.message}
                    </span>
                  </div>

                  {/* زر الحذف الأحمر: يظهر فقط إذا كان نوع الإشعار "تقييم جديد" ولديه معرف تقييم */}
                  {n.type === "NEW_RATING" && extraData.reviewId && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="ml-1 h-11 w-11 flex-shrink-0 rounded-full bg-[var(--z-danger-soft)] text-[var(--z-danger)] transition-all hover:bg-[var(--z-danger-soft)] hover:text-[var(--z-danger)]"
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
