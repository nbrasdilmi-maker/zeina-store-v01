import Image from "next/image";
import styles from "./store-loading.module.css";

/**
 * شاشة التحميل الموحدة للمتجر — مكوّن عرض خالص بلا حالة ولا بيانات.
 *
 * - الشعار: زجاجة العطر البيضاء بلمعة برتقالية فوق توهج ذهبي خفيف وظل ناعم،
 *   بنسخة ويب خفيفة (256px) تظهر فوراً على الجوال.
 * - نسختان بنفس المظهر: fullscreen لشاشة كاملة، وinline داخل المحتوى.
 * - الحركة: تنفّس هادئ للشعار + شريط تقدّم ذهبي — وتتوقف مع تقليل الحركة.
 */
export function StoreLoading({
  variant = "fullscreen",
  className,
}: {
  variant?: "fullscreen" | "inline";
  className?: string;
}) {
  const rootClass = [
    variant === "fullscreen" ? styles.fullscreen : styles.inline,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={rootClass} role="status" aria-label="جاري التحميل">
      <div className={styles.inner}>
        <div className={styles.stage}>
          <span className={styles.glow} aria-hidden="true" />
          <Image
            className={styles.logo}
            src="/brand/perfume-logo.webp"
            alt=""
            aria-hidden="true"
            width={224}
            height={224}
            sizes="112px"
            priority
          />
        </div>
        <p className={styles.brand}>زينة</p>
        <p className={styles.text}>
          جاري التحميل
          <span className={styles.dots} aria-hidden="true">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </p>
        <div className={styles.bar} aria-hidden="true">
          <span className={styles.barFill} />
        </div>
      </div>
    </div>
  );
}
