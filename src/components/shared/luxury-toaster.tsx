"use client";

/**
 * زينة ستور — نظام الإشعارات العائم (Luxury Toast)
 * ----------------------------------------------------------------------------
 * بديل احترافي/fاخر عن `window.confirm` و `alert` في كل المتجر.
 *
 * الاستخدام:
 *   const toast = useLuxuryToast();
 *   toast.success("تم الحفظ بنجاح");
 *   toast.error("تعذّر الحفظ", "تحقّق من الاتصال وحاول مجدداً");
 *
 * أو بدون-hook (من خارج مكوّن):
 *   import { luxuryToast } from "@/components/shared/luxury-toaster";
 *   luxuryToast.success("تم الحفظ");
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CheckCircle2, Info, Loader2, TriangleAlert, X, XCircle } from "lucide-react";
import styles from "./luxury-toaster.module.css";

export type ToastVariant = "success" | "error" | "warning" | "info" | "loading";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** مدة الظهور بالمللي ثانية (0 = يبقى حتى الإغلاق) */
  duration?: number;
}

export interface ToastRecord extends ToastOptions {
  id: string;
  variant: ToastVariant;
  duration: number;
  createdAt?: number;
  leaving?: boolean;
}

export interface LuxuryToastApi {
  /** استدعاء عام بخيارات كاملة (مدة 0 = يبقى حتى الإغلاق اليدوي) */
  push: (options: ToastOptions) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  loading: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
  update: (id: string, options: Partial<ToastOptions>) => void;
}

const LuxuryToastContext = createContext<LuxuryToastApi | null>(null);

const MAX_VISIBLE = 4;
const DEFAULT_DURATION = 4200;

let counter = 0;
const listeners = new Set<(toasts: ToastRecord[]) => void>();
let externalToasts: ToastRecord[] = [];

function emit() {
  listeners.forEach((fn) => fn([...externalToasts]));
}

/** واجهة الاستخدام خارج مكوّن React */
export const luxuryToast = {
  push(options: ToastOptions): string {
    const now = Date.now();
    const variant = options.variant ?? "info";
    const signature = `${variant}|${options.title}|${options.description ?? ""}`;

    // عدة طلبات API تفشل معاً (مثلاً حد الطلبات) تُنتج نفس الرسالة — نُظهر واحدة فقط.
    const duplicate = externalToasts.find(
      (toast) =>
        `${toast.variant}|${toast.title}|${toast.description ?? ""}` ===
          signature &&
        now - (toast.createdAt ?? 0) < 3000,
    );
    if (duplicate) return duplicate.id;

    counter += 1;
    const id = `zt-${now}-${counter}`;
    externalToasts = [
      ...externalToasts,
      {
        id,
        variant,
        duration: options.duration ?? DEFAULT_DURATION,
        createdAt: now,
        ...options,
      },
    ].slice(-MAX_VISIBLE);
    emit();
    return id;
  },
  success: (title: string, description?: string) =>
    luxuryToast.push({ title, description, variant: "success" }),
  error: (title: string, description?: string) =>
    luxuryToast.push({ title, description, variant: "error", duration: 6000 }),
  warning: (title: string, description?: string) =>
    luxuryToast.push({ title, description, variant: "warning" }),
  info: (title: string, description?: string) =>
    luxuryToast.push({ title, description, variant: "info" }),
  loading: (title: string, description?: string) =>
    luxuryToast.push({ title, description, variant: "loading", duration: 0 }),
  dismiss(id: string) {
    externalToasts = externalToasts.filter((t) => t.id !== id);
    emit();
  },
  update(id: string, options: Partial<ToastOptions>) {
    externalToasts = externalToasts.map((t) =>
      t.id === id ? { ...t, ...options } : t,
    );
    emit();
  },
};

const VARIANT_ICON: Record<ToastVariant, typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  warning: TriangleAlert,
  info: Info,
  loading: Loader2,
};

export function LuxuryToasterProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const remove = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 220);
  }, []);

  const schedule = useCallback(
    (id: string, duration: number) => {
      const existing = timers.current.get(id);
      if (existing) clearTimeout(existing);
      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => remove(id), duration),
        );
      }
    },
    [remove],
  );

  const push = useCallback(
    (options: ToastOptions) => {
      counter += 1;
      const id = `zt-${Date.now()}-${counter}`;
      const record: ToastRecord = {
        id,
        variant: options.variant ?? "info",
        duration: options.duration ?? DEFAULT_DURATION,
        ...options,
      };
      setToasts((prev) => [...prev, record].slice(-MAX_VISIBLE));
      schedule(id, record.duration);
      return id;
    },
    [schedule],
  );

  const update = useCallback(
    (id: string, options: Partial<ToastOptions>) => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...options } : t)),
      );
      if (options.duration !== undefined) schedule(id, options.duration);
    },
    [schedule],
  );

  // مزامنة التوستات الصادرة من خارج React
  useEffect(() => {
    const listener = (next: ToastRecord[]) => {
      setToasts(next);
      next.forEach((t) => {
        if (t.duration > 0 && !timers.current.has(t.id)) {
          schedule(t.id, t.duration);
        }
      });
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [schedule]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  // أداة تطوير: إتاحة الواجهة على window في بيئة التطوير فقط
  // (تُعرَّف بعد `api` لأن مصفوفة الاعتماديات تُقيَّم وقت الاستدعاء)

  const api = useMemo<LuxuryToastApi>(
    () => ({
      push,
      success: (title, description) => push({ title, description, variant: "success" }),
      error: (title, description) =>
        push({ title, description, variant: "error", duration: 6000 }),
      warning: (title, description) => push({ title, description, variant: "warning" }),
      info: (title, description) => push({ title, description, variant: "info" }),
      loading: (title, description) =>
        push({ title, description, variant: "loading", duration: 0 }),
      dismiss: remove,
      update,
    }),
    [push, remove, update],
  );

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      (window as unknown as { __zeinaToast?: LuxuryToastApi }).__zeinaToast = api;
    }
  }, [api]);

  return (
    <LuxuryToastContext.Provider value={api}>
      {children}
      <div
        className={styles["ztoast-layer"]}
        role="region"
        aria-label="الإشعارات"
      >
        {toasts.map((t) => {
          const Icon = VARIANT_ICON[t.variant];
          return (
            <div
              key={t.id}
              className={`${styles["ztoast"]} ${styles[`ztoast-${t.variant}`]}`}
              data-leaving={t.leaving ? "true" : undefined}
              role={t.variant === "error" ? "alert" : "status"}
              aria-live={t.variant === "error" ? "assertive" : "polite"}
            >
              <span className={styles["ztoast-icon"]} aria-hidden="true">
                <Icon
                  className={`h-[18px] w-[18px] ${t.variant === "loading" ? "animate-spin" : ""}`}
                />
              </span>
              <div className={styles["ztoast-body"]}>
                <p className={styles["ztoast-title"]}>{t.title}</p>
                {t.description ? (
                  <p className={styles["ztoast-description"]}>{t.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                className={styles["ztoast-close"]}
                onClick={() => remove(t.id)}
                aria-label="إغلاق الإشعار"
              >
                <X className="h-4 w-4" />
              </button>
              {t.duration > 0 && !t.leaving ? (
                <span
                  className={styles["ztoast-progress"]}
                  style={{ animationDuration: `${t.duration}ms` }}
                  aria-hidden="true"
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </LuxuryToastContext.Provider>
  );
}

export function useLuxuryToast(): LuxuryToastApi {
  const ctx = useContext(LuxuryToastContext);
  // عند الاستخدام خارج المزوّد نرجع للواجهة العامة (سلوك آمن)
  return ctx ?? luxuryToast;
}
