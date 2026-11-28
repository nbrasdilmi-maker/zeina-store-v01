"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { STORE_UPDATED_EVENT } from "@/components/shared/realtime-provider";
import styles from "./news-ribbon.module.css";

interface Entry {
  id: string;
  text: string;
  targetType: string | null;
  targetId: string | null;
  /** يرفقه الخادم للتصنيفات فقط — نفس آلية بطاقات الأقسام في المتجر. */
  targetSlug?: string | null;
  /** يرفقه الخادم للإعلانات — نفس وجهة بانر الإعلان. */
  targetHref?: string | null;
}

function hrefFor(entry: Entry): string {
  if (!entry.targetType || entry.targetType === "NONE") return "#";
  if (entry.targetType === "PRODUCT") return `/products/${entry.targetId || ""}`;
  if (entry.targetType === "AD") return entry.targetHref || "/products";
  if (entry.targetType === "CATEGORY") {
    const slug = entry.targetSlug || entry.targetId;
    return slug ? `/products?category=${encodeURIComponent(slug)}` : "#";
  }
  return entry.targetId || "#";
}

/** شريط إعلاني مستوحى من فكرة الـ ribbon المتحرك — تنفيذ خاص بهوية زينة. */
export function NewsRibbon() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const trackRef = useRef<HTMLDivElement>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/news-ticker", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (active) setEntries(data.entries || []);
      } catch {
        /* الشريط مكمّل — لا يكسر الصفحة عند غيابه */
      }
    };
    void load();
    const handler = () => void load();
    window.addEventListener(STORE_UPDATED_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(STORE_UPDATED_EVENT, handler);
    };
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || entries.length === 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      tweenRef.current = gsap.to(track, {
        xPercent: -50,
        duration: 28,
        ease: "none",
        repeat: -1,
      });
    }, track);

    return () => {
      tweenRef.current?.kill();
      tweenRef.current = null;
      ctx.revert();
    };
  }, [entries]);

  if (entries.length === 0) return null;

  const loop = [...entries, ...entries];

  return (
    <section className={styles.section} aria-label="شريط الإعلانات">
      <div className={styles.viewport}>
        <div ref={trackRef} className={styles.track}>
          {loop.map((entry, index) => (
            <Link
              key={`${entry.id}-${index}`}
              href={hrefFor(entry)}
              className={styles.item}
            >
              <span className={styles.dot} aria-hidden="true" />
              {entry.text}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
