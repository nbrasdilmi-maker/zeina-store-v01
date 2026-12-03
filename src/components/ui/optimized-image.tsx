"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import type { CSSProperties, MouseEventHandler } from "react";

/**
 * صورة محسّنة تعمل بأمان مع كل مصادر الصور الموجودة في المشروع.
 *
 * - الصور المحلية والصور من Unsplash تمر عبر next/image (AVIF/WebP).
 * - الصور المرفوعة كـ Base64 أو الروابط الخارجية غير المصرّح بها
 *   تُعرض كصورة عادية حتى لا تتعطل الواجهة.
 */
export interface OptimizedImageProps {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  preload?: boolean;
  loading?: "eager" | "lazy";
  onClick?: MouseEventHandler<HTMLImageElement>;
  style?: CSSProperties;
  title?: string;
}

/**
 * H4 — تحويل صور `/uploads/` عند Cloudflare فقط (الخطة المجانية تدعمه).
 * `width=auto` ⇒ الحجم المناسب للجهاز، `format=auto` ⇒ WebP/AVIF حسب المتصفح،
 * `onerror=redirect` ⇒ الصورة الأصلية تظهر إذا فشل التحويل أو تجاوز الحد.
 * لا يُطبَّق على localhost ولا على الوصول المباشر بعنوان IP ⇒ المحلي والـ8080
 * يعملان بالصورة الأصلية كما كانا، دون كسر الاختبار قبل النشر.
 */
const CLOUDFLARE_IMAGE_TRANSFORM =
  "/cdn-cgi/image/width=auto,format=auto,quality=80,onerror=redirect";

function canUseCloudflareImages(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;
  return true;
}

const noopSubscribe = () => () => {};

/** نفس القيمة على الخادم وأول رسم للعميل، ثم يتحدّث بعد التركيب بلا تحذير hydration. */
function useCloudflareImages(src: string): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => src.startsWith("/uploads/") && canUseCloudflareImages(),
    () => false,
  );
}

function canOptimize(src: string): boolean {
  if (!src || src.startsWith("data:") || src.startsWith("blob:")) {
    return false;
  }

  // مسار محلي داخل public
  if (src.startsWith("/") && !src.startsWith("//")) {
    return true;
  }

  if (!/^https?:\/\//i.test(src)) {
    return false;
  }

  try {
    const { hostname } = new URL(src);
    return hostname === "images.unsplash.com";
  } catch {
    return false;
  }
}

export function OptimizedImage({
  src,
  alt,
  className,
  fill = false,
  width,
  height,
  sizes,
  preload = false,
  loading,
  onClick,
  style,
  title,
}: OptimizedImageProps) {
  // false على الخادم وأول رسم للعميل ⇒ لا تعارض hydration، ثم يتحدّث تلقائياً.
  const useCdn = useCloudflareImages(src);

  if (!src) {
    return null;
  }

  const displaySrc =
    useCdn && src.startsWith("/uploads/")
      ? `${CLOUDFLARE_IMAGE_TRANSFORM}${src}`
      : src;

  if (!canOptimize(displaySrc)) {
    const fallbackClassName = fill
      ? `absolute inset-0 h-full w-full ${className ?? ""}`.trim()
      : className;

    return (
      <img
        src={displaySrc}
        alt={alt}
        width={fill ? undefined : width}
        height={fill ? undefined : height}
        className={fallbackClassName}
        style={style}
        onClick={onClick}
        title={title}
        loading={preload ? "eager" : (loading ?? "lazy")}
        decoding="async"
      />
    );
  }

  if (fill) {
    return (
      <Image
        src={displaySrc}
        alt={alt}
        fill
        sizes={sizes ?? "100vw"}
        className={className}
        onClick={onClick}
        style={style}
        title={title}
        preload={preload}
        loading={preload ? undefined : loading}
      />
    );
  }

  return (
    <Image
      src={displaySrc}
      alt={alt}
      width={width ?? 1200}
      height={height ?? 1200}
      sizes={sizes}
      className={className}
      onClick={onClick}
      style={style}
      title={title}
      preload={preload}
      loading={preload ? undefined : loading}
    />
  );
}
