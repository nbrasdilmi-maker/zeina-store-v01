"use client";

/**
 * زينة ستور — نافذة التأكيد الفاخرة (Confirm Dialog)
 * ----------------------------------------------------------------------------
 * بديل `window.confirm` بنافذة عربية فاخرة متجاوبة.
 *
 * الاستخدام:
 *   const confirm = useConfirm();
 *   const ok = await confirm({
 *     title: "تأكيد حذف القسم",
 *     description: "سيتم حذف القسم وكل منتجاته.",
 *     confirmText: "حذف",
 *     variant: "danger",
 *   });
 *   if (!ok) return;
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import styles from "./confirm-dialog.module.css";

export type ConfirmVariant = "default" | "danger";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: ConfirmVariant;
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
/** إعادة تحقق بكلمة المرور — تُرجع كلمة المرور أو null عند الإلغاء. */
export type StepUpFn = (reason?: string) => Promise<string | null>;

const ConfirmContext = createContext<ConfirmFn | null>(null);
const StepUpContext = createContext<StepUpFn | null>(null);

export function ConfirmDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  // نافذة إعادة التحقق (STEP_UP) — تحل محل window.prompt الذي يعلّق الواجهة.
  const [stepUpReason, setStepUpReason] = useState<string | null>(null);
  const [stepUpPassword, setStepUpPassword] = useState("");
  const stepUpResolver = useRef<((value: string | null) => void) | null>(null);

  const requestStepUp = useCallback<StepUpFn>((reason) => {
    return new Promise<string | null>((resolve) => {
      stepUpResolver.current?.(null);
      stepUpResolver.current = resolve;
      setStepUpPassword("");
      setStepUpReason(reason || "يرجى إدخال كلمة المرور لتأكيد هويتك.");
    });
  }, []);

  const settleStepUp = useCallback((value: string | null) => {
    stepUpResolver.current?.(value);
    stepUpResolver.current = null;
    setStepUpReason(null);
    setStepUpPassword("");
  }, []);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setState(options);
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setState(null);
  }, []);

  const api = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={api}>
    <StepUpContext.Provider value={requestStepUp}>
      {children}
      {state ? (
        <div
          className={styles["zconfirm-overlay"]}
          onClick={() => settle(false)}
          aria-hidden="true"
        />
      ) : null}
      {state ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="zconfirm-title"
          aria-describedby={state.description ? "zconfirm-desc" : undefined}
          className={styles["zconfirm-content"]}
        >
          <div className="flex items-start gap-3">
            <span
              className={`${styles["zconfirm-icon"]} ${
                state.variant === "danger" ? styles["zconfirm-icon-danger"] : ""
              }`}
              aria-hidden="true"
            >
              {state.variant === "danger" ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <HelpCircle className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="zconfirm-title" className={styles["zconfirm-title"]}>
                {state.title}
              </h2>
              {state.description ? (
                <p id="zconfirm-desc" className={styles["zconfirm-description"]}>
                  {state.description}
                </p>
              ) : null}
            </div>
          </div>

          <div className={styles["zconfirm-actions"]}>
            <button
              type="button"
              className={`${styles["zconfirm-btn"]} ${styles["zconfirm-btn-ghost"]}`}
              onClick={() => settle(false)}
            >
              {state.cancelText ?? "إلغاء"}
            </button>
            <button
              type="button"
              autoFocus
              className={`${styles["zconfirm-btn"]} ${
                state.variant === "danger"
                  ? styles["zconfirm-btn-danger"]
                  : styles["zconfirm-btn-primary"]
              }`}
              onClick={() => settle(true)}
            >
              {state.confirmText ?? "تأكيد"}
            </button>
          </div>
        </div>
      ) : null}

      {stepUpReason !== null ? (
        <>
          <div className={styles["zconfirm-overlay"]} onClick={() => settleStepUp(null)} aria-hidden="true" />
          <div role="alertdialog" aria-modal="true" aria-labelledby="zstepup-title" className={styles["zconfirm-content"]}>
            <div className="flex items-start gap-3">
              <span className={styles["zconfirm-icon"]} aria-hidden="true">
                <HelpCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="zstepup-title" className={styles["zconfirm-title"]}>تأكيد الهوية</h2>
                <p className={styles["zconfirm-description"]}>{stepUpReason}</p>
              </div>
            </div>
            <input
              type="password"
              autoFocus
              value={stepUpPassword}
              onChange={(e) => setStepUpPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && stepUpPassword.trim()) settleStepUp(stepUpPassword);
                if (e.key === "Escape") settleStepUp(null);
              }}
              placeholder="كلمة المرور"
              className="mt-4 w-full rounded-lg border border-[var(--z-border,#E4D9C8)] bg-[var(--z-surface,#fff)] px-4 py-3 text-sm outline-none focus:border-[var(--gold,#C9A962)]"
            />
            <div className={styles["zconfirm-actions"]}>
              <button type="button" className={`${styles["zconfirm-btn"]} ${styles["zconfirm-btn-ghost"]}`} onClick={() => settleStepUp(null)}>
                إلغاء
              </button>
              <button
                type="button"
                autoFocus
                disabled={!stepUpPassword.trim()}
                className={`${styles["zconfirm-btn"]} ${styles["zconfirm-btn-primary"]} disabled:opacity-50`}
                onClick={() => settleStepUp(stepUpPassword)}
              >
                تأكيد
              </button>
            </div>
          </div>
        </>
      ) : null}
    </StepUpContext.Provider>
    </ConfirmContext.Provider>
  );
}

/**
 * يعيد دالة `confirm` تعيد Promise<boolean>.
 * خارج المزوّد تُرجع `false` (سلوك آمن — لا تنفيذ عشوائي).
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  return useMemo(
    () =>
      ctx ??
      (async () => {
        if (typeof window !== "undefined") {
          return window.confirm("تأكيد الإجراء؟");
        }
        return false;
      }),
    [ctx],
  );
}

/** يعيد دالة إعادة تحقق آمنة — خارج المزوّد تُلغى العملية (لا window.prompt). */
export function useStepUp(): StepUpFn {
  const ctx = useContext(StepUpContext);
  return useMemo(() => ctx ?? (async () => null), [ctx]);
}
