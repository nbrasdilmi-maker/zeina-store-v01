"use client";

/**
 * Depth Carousel — نسخة محوّرة خصيصاً لمتجر زينة.
 *
 * المصدر الأصلي: React Bits / DavidHDev/react-bits
 *   src/content/Components/DepthCarousel/DepthCarousel.jsx
 * الترخيص: MIT + Commons Clause v1.0 — يُستخدم داخل هذا المنتج فقط،
 * ولا يُعاد بيعه أو توزيعه كمكوّن مستقل. نُقلت فكرة الحركة فقط،
 * مع إضافة `renderItem` حتى تحمل البطاقات الحقيقية (ProductCard)
 * بياناتها وأزرارها كما هي بدل أن تكون صوراً بلا تفاعل.
 *
 * فروق مقصودة عن المصدر:
 *  - `renderItem` يعرض بطاقة المنتج بدل `<img>`، ويُبقي كل callbacks سليمة.
 *  - لا فلتر brightness/blur على بطاقات المنتجات (نص السعر يجب أن يبقى واضحاً).
 *  - دعم RTL في الاتجاه والسحب، وحماية أزرار البطاقة من التقاط السحب.
 *  - ألوان الأسهم/Nقاط بهوية زينة بدل أبيض/رمادي المصدر.
 *  - لا تبعيات جديدة: gsap موجود أصلاً في المشروع.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import gsap from "gsap";
import styles from "./depth-carousel.module.css";

export interface DepthCarouselItem {
  image: string;
  alt?: string;
  /** بيانات إضافية يمرّرها المستدعي إلى `renderItem` (مثلاً المنتج كاملاً). */
  [key: string]: unknown;
}

export interface DepthCarouselProps {
  items?: Array<string | DepthCarouselItem>;
  /** إن وُجد، يُعرض بدل الصورة الافتراضية — مكان إدراج ProductCard. */
  renderItem?: (item: DepthCarouselItem, index: number) => ReactNode;
  cardWidth?: number;
  cardHeight?: number;
  radius?: number;
  depth?: number;
  spread?: number;
  tilt?: number;
  tiltDirection?: "right" | "left";
  perspective?: number;
  visibleCards?: number;
  falloff?: number;
  blur?: number;
  duration?: number;
  ease?: string;
  autoplay?: boolean;
  autoplayDelay?: number;
  loop?: boolean;
  showControls?: boolean;
  showIndicators?: boolean;
  label?: string;
  className?: string;
  onChange?: (index: number, item: DepthCarouselItem | undefined) => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const normalizeItem = (input: string | DepthCarouselItem): DepthCarouselItem =>
  typeof input === "string" ? { image: input, alt: "" } : input;

const isInteractive = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(target.closest("button, a, input, textarea, select, [role='button']"));

interface DragState {
  x: number;
  startPos: number;
  lastX: number;
  lastT: number;
  v: number;
  moved: boolean;
  id: number;
  rtl: boolean;
}

export function DepthCarousel({
  items = [],
  renderItem,
  cardWidth = 300,
  cardHeight = 380,
  radius = 18,
  depth = 220,
  spread = 90,
  tilt = 22,
  tiltDirection = "right",
  perspective = 1400,
  visibleCards = 4,
  falloff = 0.2,
  blur = 0,
  duration = 700,
  ease = "power3.out",
  autoplay = false,
  autoplayDelay = 3200,
  loop = true,
  showControls = true,
  showIndicators = true,
  label = "شريط منتجات",
  className = "",
  onChange,
}: DepthCarouselProps) {
  const data = useMemo(
    () => (Array.isArray(items) ? items : []).map(normalizeItem),
    [items],
  );
  const count = data.length;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const overlayRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const posRef = useRef(0);
  const focusRef = useRef(0);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const scaleRef = useRef(1);
  const onChangeRef = useRef(onChange);
  const dragRef = useRef<DragState | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const reducedRef = useRef(false);
  const rtlRef = useRef(false);
  const customRef = useRef(Boolean(renderItem));

  const [active, setActive] = useState(0);

  const cfgRef = useRef({
    count,
    depth,
    spread,
    tilt,
    tiltDirection,
    visibleCards,
    falloff,
    blur,
    duration,
    ease,
    loop,
    cardWidth,
    autoplayDelay,
  });

  // الأصل يحدّث الـ refs أثناء الرسم؛ قواعد React 19 تمنع ذلك،
  // فنقلناه إلى effect — مع القيم الابتدائية تظل صحيحة من useRef.
  useEffect(() => {
    customRef.current = Boolean(renderItem);
    onChangeRef.current = onChange;
    cfgRef.current = {
      count,
      depth,
      spread,
      tilt,
      tiltDirection,
      visibleCards,
      falloff,
      blur,
      duration,
      ease,
      loop,
      cardWidth,
      autoplayDelay,
    };
  }, [
    renderItem,
    onChange,
    count,
    depth,
    spread,
    tilt,
    tiltDirection,
    visibleCards,
    falloff,
    blur,
    duration,
    ease,
    loop,
    cardWidth,
    autoplayDelay,
  ]);

  const layout = useCallback((pos: number) => {
    const cfg = cfgRef.current;
    const n = cfg.count;
    if (!n) return;

    const dir =
      (cfg.tiltDirection === "left" ? -1 : 1) * (rtlRef.current ? -1 : 1);
    const sc = scaleRef.current;

    for (let i = 0; i < n; i++) {
      const el = cardRefs.current[i];
      if (!el) continue;

      let d = i - pos;
      if (cfg.loop && n > 1) {
        d = ((d % n) + n) % n;
        if (d > n / 2) d -= n;
      }

      const back = Math.max(0, d);
      const az = Math.abs(d);
      const shown = az <= cfg.visibleCards + 0.5;

      const tz = -cfg.depth * d;
      const tx = dir * cfg.spread * d;
      const ry = dir * cfg.tilt * clamp(d, 0, 1);

      let opacity = d < 0 ? Math.max(0, 1 + d) : 1;
      if (!shown) opacity = 0;

      const brightness = Math.max(0.15, 1 - back * cfg.falloff);
      const blurPx =
        cfg.blur > 0
          ? Math.min(cfg.blur, (back / Math.max(1, cfg.visibleCards)) * cfg.blur)
          : 0;
      const zi = Math.round(2000 - d * 20);

      el.style.transform = `translate(-50%, -50%) scale(${sc}) translateX(${tx.toFixed(2)}px) translateZ(${tz.toFixed(2)}px) rotateY(${ry.toFixed(3)}deg)`;
      el.style.opacity = opacity.toFixed(3);
      // بطاقات المنتجات لا تُعتَّم ولا تُضبَّب: السعر والنص يجب أن يبقيا واضحين.
      el.style.filter = customRef.current
        ? "none"
        : `brightness(${brightness.toFixed(3)}) blur(${blurPx.toFixed(2)}px)`;
      el.style.zIndex = String(zi);
      el.style.pointerEvents = shown && opacity > 0.05 ? "auto" : "none";

      const ov = overlayRefs.current[i];
      if (ov) ov.style.opacity = clamp(back * cfg.falloff * 1.25, 0, 0.86).toFixed(3);
    }
  }, []);

  const notify = useCallback(
    (idx: number) => {
      setActive(idx);
      onChangeRef.current?.(idx, data[idx]);
    },
    [data],
  );

  const tweenTo = useCallback(
    (target: number, animate: boolean) => {
      tweenRef.current?.kill();
      const cfg = cfgRef.current;
      const proxy = { p: posRef.current };
      const dur = animate && !reducedRef.current ? cfg.duration / 1000 : 0;
      tweenRef.current = gsap.to(proxy, {
        p: target,
        duration: dur,
        ease: cfg.ease,
        overwrite: true,
        onUpdate: () => {
          posRef.current = proxy.p;
          layout(proxy.p);
        },
        onComplete: () => {
          const n = cfg.count;
          if (n > 0) posRef.current = ((posRef.current % n) + n) % n;
          layout(posRef.current);
        },
      });
    },
    [layout],
  );

  const setFocus = useCallback(
    (rawIndex: number, animate = true) => {
      const cfg = cfgRef.current;
      const n = cfg.count;
      if (!n) return;
      const idx = cfg.loop ? ((rawIndex % n) + n) % n : clamp(rawIndex, 0, n - 1);
      let delta = idx - posRef.current;
      if (cfg.loop && n > 1) {
        delta = ((delta % n) + n) % n;
        if (delta > n / 2) delta -= n;
      }
      tweenTo(posRef.current + delta, animate);
      if (idx !== focusRef.current) {
        focusRef.current = idx;
        notify(idx);
      }
    },
    [tweenTo, notify],
  );

  const navigateBy = useCallback(
    (step: number) => setFocus(focusRef.current + (rtlRef.current ? -step : step), true),
    [setFocus],
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    rtlRef.current = window.getComputedStyle(root).direction === "rtl";
    const ro = new ResizeObserver((entries) => {
      const w = entries[0].contentRect.width;
      const cfg = cfgRef.current;
      // توسيع مقياس الجوال فقط: البطاقة الأصلية 300×380 تبقى كما هي على المكتب،
      // لكننا نقلّل الهامش المحسوب ونرفع الحد الأدنى حتى لا تبدو صغيرة على الهاتف.
      const needed = cfg.cardWidth + Math.abs(cfg.spread) * 1.2 + 36;
      scaleRef.current = clamp(w / needed, 0.6, 1);
      layout(posRef.current);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [layout]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const cfg = cfgRef.current;
      if (cfg.count < 2) return;
      e.preventDefault();
      tweenRef.current?.kill();
      const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const delta = e.deltaMode === 1 ? raw * 24 : raw;
      const step = clamp(delta / (cfg.cardWidth * 0.9), -0.6, 0.6);
      posRef.current += step * (rtlRef.current ? -1 : 1);
      layout(posRef.current);
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = window.setTimeout(
        () => setFocus(Math.round(posRef.current), true),
        130,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    };
  }, [layout, setFocus]);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const cfg = cfgRef.current;
    if (cfg.count < 2) return;
    // لا نبدأ سحباً عند الضغط على زر/رابط داخل بطاقة المنتج.
    if (customRef.current && isInteractive(e.target)) return;
    tweenRef.current?.kill();
    const root = rootRef.current;
    dragRef.current = {
      x: e.clientX,
      startPos: posRef.current,
      lastX: e.clientX,
      lastT: performance.now(),
      v: 0,
      moved: false,
      id: e.pointerId,
      rtl: root ? window.getComputedStyle(root).direction === "rtl" : false,
    };
  }, []);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const cfg = cfgRef.current;
      const stepPx = Math.max(cfg.cardWidth * 0.55 * scaleRef.current, 40);
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) {
        drag.moved = true;
        rootRef.current?.setPointerCapture(drag.id);
      }
      if (!drag.moved) return;
      const now = performance.now();
      const dt = Math.max(now - drag.lastT, 1);
      drag.v = (e.clientX - drag.lastX) / dt;
      drag.lastX = e.clientX;
      drag.lastT = now;
      const sign = drag.rtl ? 1 : -1;
      posRef.current = drag.startPos + (sign * dx) / stepPx;
      layout(posRef.current);
    },
    [layout],
  );

  const onPointerEnd = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (!drag.moved) return;
    const cfg = cfgRef.current;
    const stepPx = Math.max(cfg.cardWidth * 0.55 * scaleRef.current, 40);
    const projected =
      posRef.current - ((drag.v * 180 * (drag.rtl ? -1 : 1)) / stepPx);
    setFocus(Math.round(projected), true);
  }, [setFocus]);

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (customRef.current && isInteractive(e.target)) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigateBy(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        navigateBy(1);
      } else if (e.key === "Home") {
        e.preventDefault();
        setFocus(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        setFocus(Math.max(0, cfgRef.current.count - 1), true);
      }
    },
    [navigateBy, setFocus],
  );

  const onCardClick = useCallback(
    (index: number) => {
      if (dragRef.current?.moved) return;
      setFocus(index, true);
    },
    [setFocus],
  );

  useEffect(() => {
    reducedRef.current =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!autoplay || reducedRef.current || count < 2) return;
    const root = rootRef.current;
    let hovered = false;
    let focused = false;
    const stop = () => {
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    };
    const start = () => {
      stop();
      autoTimerRef.current = window.setInterval(() => {
        if (!hovered && !focused) navigateBy(1);
      }, Math.max(cfgRef.current.autoplayDelay, 600));
    };
    const onEnter = () => {
      hovered = true;
    };
    const onLeave = () => {
      hovered = false;
    };
    const onFocusIn = () => {
      focused = true;
    };
    const onFocusOut = () => {
      focused = false;
    };
    root?.addEventListener("mouseenter", onEnter);
    root?.addEventListener("mouseleave", onLeave);
    root?.addEventListener("focusin", onFocusIn);
    root?.addEventListener("focusout", onFocusOut);
    start();
    return () => {
      stop();
      root?.removeEventListener("mouseenter", onEnter);
      root?.removeEventListener("mouseleave", onLeave);
      root?.removeEventListener("focusin", onFocusIn);
      root?.removeEventListener("focusout", onFocusOut);
    };
  }, [autoplay, autoplayDelay, count, navigateBy]);

  useEffect(() => {
    layout(posRef.current);
  }, [
    layout,
    depth,
    spread,
    tilt,
    tiltDirection,
    visibleCards,
    falloff,
    blur,
    cardWidth,
    cardHeight,
    radius,
    count,
  ]);

  useEffect(
    () => () => {
      tweenRef.current?.kill();
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
    },
    [],
  );

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${className}`.trim()}
      style={{ "--dc-perspective": `${perspective}px` } as CSSProperties}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
    >
      <div className={styles.stage}>
        {data.map((item, i) => (
          <div
            key={i}
            className={styles.card}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            style={{
              width: cardWidth,
              height: cardHeight,
              borderRadius: radius,
              background: renderItem ? "transparent" : undefined,
              willChange: renderItem ? "transform, opacity" : undefined,
            }}
            aria-roledescription="slide"
            aria-label={`${i + 1} / ${count}`}
            aria-hidden={renderItem ? undefined : active !== i}
            onClick={renderItem ? undefined : () => onCardClick(i)}
          >
            {renderItem ? (
              renderItem(item, i)
            ) : (
              <img
                className={styles.img}
                src={item.image}
                alt={item.alt || ""}
                draggable={false}
              />
            )}
            {!renderItem && (
              <span
                className={styles.tint}
                ref={(el) => {
                  overlayRefs.current[i] = el;
                }}
                style={{ background: "#1C1C1C" }}
              />
            )}
          </div>
        ))}
      </div>

      {showControls && count > 1 && (
        <>
          <button
            type="button"
            className={`${styles.arrow} ${styles.arrowPrev}`}
            aria-label="السابق"
            onClick={() => navigateBy(-1)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M15 5l-7 7 7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.arrow} ${styles.arrowNext}`}
            aria-label="التالي"
            onClick={() => navigateBy(1)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </>
      )}

      {showIndicators && count > 1 && (
        <div className={styles.dots} role="tablist" aria-label="مؤشرات الشريط">
          {data.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={active === i}
              aria-label={`الانتقال إلى ${i + 1}`}
              className={`${styles.dot} ${active === i ? styles.dotActive : ""}`}
              onClick={() => setFocus(i, true)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default DepthCarousel;
