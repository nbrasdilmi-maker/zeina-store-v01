"use client";

/**
 * ChromaRail — صف أفقي فاخر للفئات والماركات.
 * مقتبس من نموذج معزول مبني على روح ChromaGrid (مكتبة React Bits):
 *  - تمرير تلقائي على دفعات من اليمين إلى اليسار في RTL.
 *  - سحب يدوي بالماوس + تمرير أصلي باللمس + عجلة الفأرة.
 *  - عدد بطاقات متجاوب: 3 جوال / 8 تابلت / 10 مكتب / 12 شاشة عريضة.
 *  - توهّج برتقالي يتبع المؤشر، مطابق لهوية زينة على السوشيال ميديا.
 *  - احترام prefers-reduced-motion وإيقاف الحركة أثناء التفاعل.
 *
 * لا يعرف المكوّن شيئاً عن المنتجات أو السلة أو API — يستقبل عناصر و renderItem فقط.
 */

import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from "react";
import styles from "./chroma-rail.module.css";

export interface ChromaRailProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  label: string;
  className?: string;
  intervalMs?: number;
}

interface DragState {
  id: number;
  x: number;
  left: number;
  moved: boolean;
}

export function ChromaRail<T>({
  items,
  renderItem,
  label,
  className = "",
  intervalMs = 3800,
}: ChromaRailProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    reducedRef.current =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    if (timerRef.current !== null || pausedRef.current || reducedRef.current) return;
    timerRef.current = window.setInterval(() => {
      const track = trackRef.current;
      if (!track) return;
      const shell = track.querySelector<HTMLElement>("[data-chroma-shell]");
      if (!shell) return;
      const gap = parseFloat(window.getComputedStyle(track).columnGap) || 12;
      const amount = shell.getBoundingClientRect().width + gap;
      const rtl = window.getComputedStyle(track).direction === "rtl";
      const behavior = reducedRef.current ? "auto" : "smooth";
      track.scrollBy({ left: amount * (rtl ? -1 : 1), behavior });
      window.setTimeout(() => {
        const max = track.scrollWidth - track.clientWidth;
        if (Math.abs(track.scrollLeft) >= max - 2) {
          track.scrollTo({ left: 0, behavior });
        }
      }, reducedRef.current ? 0 : 460);
    }, intervalMs);
  }, [intervalMs]);

  const pause = useCallback(() => {
    pausedRef.current = true;
    stop();
  }, [stop]);

  const resume = useCallback(() => {
    if (dragRef.current) return;
    pausedRef.current = false;
    start();
  }, [start]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const applyCount = () => {
      const w = track.clientWidth;
      const count = w < 600 ? 3 : w < 1024 ? 8 : w < 1440 ? 10 : 12;
      track.style.setProperty("--visible-count", String(count));
    };

    const ro = new ResizeObserver(applyCount);
    ro.observe(track);
    applyCount();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      reducedRef.current = media.matches;
      if (media.matches) stop();
      else resume();
    };
    media.addEventListener("change", onChange);
    start();
    return () => {
      media.removeEventListener("change", onChange);
      stop();
    };
  }, [start, stop, resume]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const track = trackRef.current;
      if (!track) return;
      dragRef.current = {
        id: e.pointerId,
        x: e.clientX,
        left: track.scrollLeft,
        moved: false,
      };
      pause();
    },
    [pause],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const track = trackRef.current;
      if (!drag || !track || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) {
        drag.moved = true;
        track.classList.add(styles.dragging);
        try {
          track.setPointerCapture(drag.id);
        } catch {
          /* تجاهل */
        }
      }
      if (!drag.moved) return;
      const rtl = window.getComputedStyle(track).direction === "rtl";
      track.scrollLeft = drag.left + (rtl ? dx : -dx);
    },
    [],
  );

  const onPointerEnd = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    trackRef.current?.classList.remove(styles.dragging);
    if (drag.moved) window.setTimeout(resume, 900);
    else resume();
  }, [resume]);

  const onWheelCapture = useCallback(
    (e: ReactWheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey) return;
      const track = trackRef.current;
      if (!track) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      const rtl = window.getComputedStyle(track).direction === "rtl";
      e.preventDefault();
      pause();
      track.scrollBy({ left: delta * (rtl ? -1 : 1), behavior: "auto" });
      window.setTimeout(resume, 900);
    },
    [pause, resume],
  );

  const onGlowMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const shell = e.currentTarget;
      const rect = shell.getBoundingClientRect();
      shell.style.setProperty("--chroma-mx", `${(e.clientX - rect.left).toFixed(1)}px`);
      shell.style.setProperty("--chroma-my", `${(e.clientY - rect.top).toFixed(1)}px`);
      shell.style.setProperty("--chroma-glow", "1");
    },
    [],
  );

  const onGlowLeave = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--chroma-glow", "0");
  }, []);

  return (
    <div
      className={`${styles.rail} ${className}`.trim()}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div
        ref={trackRef}
        className={styles.track}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerEnter={pause}
        onPointerLeave={resume}
        onFocusCapture={pause}
        onBlurCapture={resume}
        onWheelCapture={onWheelCapture}
      >
        {items.map((item, index) => (
          <div
            key={index}
            className={styles.shell}
            data-chroma-shell=""
            onPointerMove={onGlowMove}
            onPointerLeave={onGlowLeave}
          >
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default ChromaRail;
