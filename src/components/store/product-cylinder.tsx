"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/** Layout effect على العميل فقط — يطبّق الوضعية قبل أول رسم فلا وميض، وبلا تحذير SSR. */
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./product-cylinder.module.css";

/**
 * شريط منتجات أفقي بتأثير أسطوانة ثلاثي الأبعاد.
 *
 * - التمرير أصلي بالكامل (لمس/عجلة/لوحة مفاتيح) مع scroll-snap.
 * - الشيفرة لا تغيّر سوى pose كل بطاقة داخل إطار الرسم، ثم تتوقف.
 * - عند prefers-reduced-motion يبقى الشريط مسطّحًا وسليمًا.
 */
export function ProductCylinder({
  label,
  children,
  tone = "dark",
  layout = "focused",
}: {
  label: string;
  children: ReactNode;
  /** لون الحاوية المحيطة — يضبط لون التلاشي والأدوات */
  tone?: "dark" | "light";
  /** focused: بطاقة مركزية كبيرة · full: صف أوسع بعدد بطاقات أكبر */
  layout?: "focused" | "full";
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef<HTMLButtonElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const metricsRef = useRef({ rtl: true, gap: 12, angle: 24, depth: 96 });
  const itemCount = Children.count(children);

  const readMetrics = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const style = window.getComputedStyle(track);
    const small = window.matchMedia("(max-width: 767px)").matches;
    metricsRef.current = {
      rtl: style.direction === "rtl",
      gap: Number.parseFloat(style.columnGap || "0") || 0,
      angle: small ? 15 : 24,
      depth: small ? 44 : 96,
    };
  }, []);

  const apply = useCallback(() => {
    frameRef.current = null;
    const track = trackRef.current;
    if (!track) return;

    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const position = Math.min(max, Math.max(0, Math.abs(track.scrollLeft)));
    const ratio = max > 0 ? position / max : 1;

    const items = Array.from(track.children).filter(
      (node): node is HTMLElement => node instanceof HTMLElement,
    );

    /*
     * With only a few products the row barely overflows; centering snap would
     * otherwise start it mid-scroll and show a misleading progress value.
     */
    const itemWidth = items[0]?.offsetWidth ?? 0;
    const isStatic = max <= 0 || (itemWidth > 0 && max < itemWidth / 2);
    if (isStatic && track.dataset.static !== "true") {
      track.dataset.static = "true";
      track.scrollLeft = 0;
    } else if (!isStatic && track.dataset.static === "true") {
      delete track.dataset.static;
    }

    if (barRef.current) {
      barRef.current.style.width = isStatic
        ? "100%"
        : `${Math.max(8, ratio * 100).toFixed(2)}%`;
    }
    if (prevRef.current) prevRef.current.disabled = isStatic || position <= 1;
    if (nextRef.current) {
      nextRef.current.disabled = isStatic || position >= max - 1;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      for (const item of items) {
        const pose = item.firstElementChild as HTMLElement | null;
        if (!pose) continue;
        pose.style.transform = "";
        pose.style.opacity = "";
        pose.style.zIndex = "";
      }
      return;
    }

    const { rtl, gap, angle, depth } = metricsRef.current;
    const box = track.getBoundingClientRect();
    const center = box.left + box.width / 2;
    const direction = rtl ? -1 : 1;

    /* Batch every read before the writes, so the frame keeps a single layout pass. */
    const poses = items.map((item) => {
      const rect = item.getBoundingClientRect();
      const itemCenter = rect.left + rect.width / 2;
      const signed = rtl ? center - itemCenter : itemCenter - center;
      const unit = rect.width + gap || 1;
      const distance = Math.min(3.2, Math.abs(signed / unit));
      const falloff = 1 - Math.exp(-distance / 1.15);
      /* The snap target stays untransformed — only the inner pose is rotated. */
      const pose = item.firstElementChild as HTMLElement | null;
      return {
        pose,
        distance,
        falloff,
        rotate: direction * Math.sign(signed) * angle * falloff,
        y: 4 * falloff,
        z: -depth * falloff,
        scale: 1 - 0.065 * falloff,
        opacity: 1 - 0.2 * falloff,
      };
    });

    for (const pose of poses) {
      if (!pose.pose) continue;
      pose.pose.style.transform =
        `translate3d(0px, ${pose.y.toFixed(2)}px, ${pose.z.toFixed(2)}px) ` +
        `rotateY(${pose.rotate.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`;
      pose.pose.style.opacity = pose.opacity.toFixed(3);
      pose.pose.style.zIndex = String(100 - Math.round(pose.distance * 10));
    }
  }, []);

  const schedule = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(apply);
  }, [apply]);

  useIsomorphicLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    readMetrics();
    // تطبيق فوري قبل أول رسم — البطاقات تولد بوضعيتها الصحيحة بلا وميض مسطّح.
    apply();

    const onScroll = () => schedule();
    track.addEventListener("scroll", onScroll, { passive: true });

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            readMetrics();
            schedule();
          });
    resizeObserver?.observe(track);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => schedule();
    motionQuery.addEventListener("change", onMotionChange);

    if (document.fonts) {
      document.fonts.ready.then(schedule).catch(() => undefined);
    }

    return () => {
      track.removeEventListener("scroll", onScroll);
      resizeObserver?.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [itemCount, readMetrics, schedule, apply]);

  const nudge = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const { rtl, gap } = metricsRef.current;
    const firstItem = track.firstElementChild as HTMLElement | null;
    /* Advance exactly one card so mandatory snapping cannot fall back to the current one. */
    const amount = Math.max(1, (firstItem?.offsetWidth ?? track.clientWidth) + gap);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: direction * amount * (rtl ? -1 : 1),
      behavior: reduced ? "auto" : "smooth",
    });
  };

  const jumpToEdge = (edge: "start" | "end") => {
    const track = trackRef.current;
    if (!track) return;
    const { rtl } = metricsRef.current;
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const end = rtl ? -max : max;
    track.scrollTo({
      left: edge === "start" ? 0 : end,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      nudge(-1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      nudge(1);
    } else if (event.key === "Home") {
      event.preventDefault();
      jumpToEdge("start");
    } else if (event.key === "End") {
      event.preventDefault();
      jumpToEdge("end");
    }
  };

  return (
    <div className={styles.stage} data-tone={tone} data-layout={layout}>
      <div className={styles.viewport}>
        <div
          ref={trackRef}
          role="region"
          aria-roledescription="عرض منتجات"
          aria-label={label}
          tabIndex={0}
          onKeyDown={onKeyDown}
          className={styles.track}
        >
          {Children.toArray(children).map((child, index) => (
            <div
              key={
                isValidElement(child) && child.key !== null
                  ? child.key
                  : `cylinder-item-${index}`
              }
              className={styles.item}
            >
              <div className={styles.pose}>{child}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.controls}>
        <button
          ref={prevRef}
          type="button"
          aria-label="السابق"
          onClick={() => nudge(-1)}
          className={styles.arrow}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className={styles.progress} aria-hidden="true">
          <div ref={barRef} className={styles.progressBar} />
        </div>

        <button
          ref={nextRef}
          type="button"
          aria-label="التالي"
          onClick={() => nudge(1)}
          className={styles.arrow}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
