import Image from "next/image";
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
  if (!src) {
    return null;
  }

  if (!canOptimize(src)) {
    const fallbackClassName = fill
      ? `absolute inset-0 h-full w-full ${className ?? ""}`.trim()
      : className;

    return (
      <img
        src={src}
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
        src={src}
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
      src={src}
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
