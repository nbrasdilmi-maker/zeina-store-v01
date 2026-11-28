"use client";

import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import styles from "./ad-banner.module.css";

export interface AdBannerData {
  id: string;
  image: string;
  titleAr: string;
  descriptionAr?: string | null;
  text?: string | null;
  price?: number | null;
  videoUrl?: string | null;
  href: string;
}

/** بانر عريض كامل العرض — نفس بيانات لوحة الإعلانات، بهوية زينة. */
export function AdBanner({
  ad,
  inline = false,
}: {
  ad: AdBannerData;
  /** داخل شبكة منتجات: بدون هوامش إضافية حتى يحاذي البطاقات. */
  inline?: boolean;
}) {
  const title = ad.text || ad.titleAr;

  return (
    <div className={`${styles.section} ${inline ? styles.inline : ""}`}>
      <Link href={ad.href} className={styles.link} aria-label={title}>
        <div className={styles.frame}>
          {ad.videoUrl ? (
            <video
              src={ad.videoUrl}
              poster={ad.image || undefined}
              muted
              playsInline
              autoPlay
              loop
              preload="metadata"
              className="absolute inset-0 h-full w-full"
            />
          ) : (
            <OptimizedImage
              src={ad.image}
              alt={title}
              fill
              sizes="(max-width: 767px) 100vw, 1200px"
              className="object-cover"
            />
          )}
          <div className={styles.veil} aria-hidden="true" />
          <div className={styles.content}>
            <div className={styles.copy}>
              <span className={styles.kicker}>
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                عرض زينة
              </span>
              <p className={styles.title}>{title}</p>
              {ad.descriptionAr && (
                <p className={styles.description}>{ad.descriptionAr}</p>
              )}
            </div>
            <div className={styles.side}>
              {ad.price ? (
                <span className={styles.price}>
                  {ad.price.toLocaleString("ar-YE")} ر.ي
                </span>
              ) : null}
              <span className={styles.cta}>
                اكتشف العرض
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
}
