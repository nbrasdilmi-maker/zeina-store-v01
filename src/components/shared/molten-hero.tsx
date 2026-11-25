"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useRouter } from "next/navigation";
import styles from "./molten-hero.module.css";
import { OptimizedImage } from "@/components/ui/optimized-image";

const TRAIL = 14;
const QUALITY = 0.55;
const AUTO_PILOT = 4;
const FLOW = 1;
const RELIEF = 0.22;
const HEAT = 1;
const COOL = 2.4;
const BEND = 1;
const SEAMS = 1;

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uT;
uniform float uIn;
uniform vec2 uP;
uniform float uPon;
uniform vec2 uBend;
uniform vec4 uTrail[${TRAIL}];
uniform vec3 uCast;
uniform float uCastOn;
uniform float uRelief;
uniform float uHeat;
uniform float uCool;
uniform float uSeams;
uniform vec3 uGold;
uniform vec3 uEmber;
uniform vec3 uDeep;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 M = mat2(0.8, 0.6, -0.6, 0.8);
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = M * p * 2.02 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
float soft(vec2 p) { return 0.62 * noise(p) + 0.38 * noise(M * p * 2.1 + 3.1); }

float heatAt(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < ${TRAIL}; i++) {
    vec4 d = uTrail[i];
    if (d.w > 0.0) {
      vec2 q = p - d.xy;
      float sg = 0.006 + 0.018 * d.z;
      h += d.w * exp(-dot(q, q) / sg) * exp(-d.z * uCool);
    }
  }
  float r = length(p - uCast.xy);
  h += uCastOn * exp(-pow((r - uCast.z) / 0.085, 2.0)) * (1.0 - smoothstep(0.25, 1.7, uCast.z)) * 1.4;
  return (1.0 - exp(-h * 1.7)) * uHeat;
}

float height(vec2 p, float ht) {
  vec2 d = p - uP;
  float g = exp(-dot(d, d) / 0.05) * uPon;
  vec2 q = p - uBend * g * 0.32;
  float t = uT;
  vec2 w = vec2(soft(q * 1.2 + vec2(0.0, t * 0.06)), soft(q * 1.2 + vec2(4.3, 1.7) - t * 0.05));
  float h = fbm(q * 1.5 + (w - 0.5) * 1.7 + vec2(t * 0.035, -t * 0.02));
  return h + ht * 0.04;
}

vec3 studio(vec3 r) {
  float y = r.y;
  float x = r.x;
  vec3 c = vec3(0.012, 0.009, 0.007);
  float b = y + 0.15 - 0.05 * x;
  c += uGold * 0.6 * exp(-b * b / 0.008);
  c += vec3(1.0, 0.95, 0.86) * exp(-b * b / 0.0007) * 0.85;
  float b2 = y - 0.1 + 0.03 * x;
  c += uGold * 0.4 * exp(-b2 * b2 / 0.0005);
  c += uEmber * 0.1 * smoothstep(-0.05, -0.45, y);
  float sx = x - uP.x * 0.42;
  c += mix(uGold, vec3(1.0), 0.3) * 0.38 * exp(-sx * sx / 0.0035) * smoothstep(-0.4, 0.05, y) * (0.35 + 0.65 * uPon);
  return c;
}

vec3 ramp(float t) {
  vec3 c = mix(vec3(0.0), uDeep, smoothstep(0.0, 0.22, t));
  c = mix(c, uEmber, smoothstep(0.18, 0.6, t));
  c = mix(c, uGold, smoothstep(0.55, 0.95, t));
  return mix(c, vec3(1.0, 0.96, 0.88), smoothstep(0.95, 1.5, t));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - 0.5 * uRes) / min(uRes.x, uRes.y);
  float ht = heatAt(uv);

  float e = 0.004;
  float h0 = height(uv, ht);
  float hx = height(uv + vec2(e, 0.0), ht);
  float hy = height(uv + vec2(0.0, e), ht);
  vec2 grad = vec2(hx - h0, hy - h0) / e;
  vec3 n = normalize(vec3(-grad * uRelief, 1.0));

  vec3 v = normalize(vec3(uv * 0.5, -1.0));
  vec3 r = reflect(v, n);
  float fres = pow(1.0 - clamp(dot(n, -v), 0.0, 1.0), 3.0);
  vec3 metal = studio(r) * mix(uGold, vec3(1.0), 0.18 + fres * 0.6) + uGold * 0.02;

  float gl = max(length(grad), 0.001);
  float w = 0.005 + ht * 0.03;
  float d1 = abs(h0 - 0.5) / gl;
  float d2 = abs(h0 - 0.62) / gl;
  float seam = exp(-d1 * d1 / (w * w)) + 0.45 * exp(-d2 * d2 / (w * w * 0.6));
  float pool = 0.35 + 0.65 * smoothstep(0.62, 0.38, h0);
  float T = seam * uSeams * (0.3 + ht * 1.25) + ht * 0.85 * pool;
  float Tc = clamp(T, 0.0, 1.5);

  vec2 q = frag / uRes;
  float top = mix(0.07, 1.0, smoothstep(0.92, 0.3, q.y));
  float sides = smoothstep(-0.05, 0.22, q.x) * smoothstep(1.05, 0.78, q.x);
  vec2 wq = (q - vec2(0.5, 0.56)) * vec2(uRes.x / uRes.y, 1.0) / vec2(0.62, 0.3);
  float words = 1.0 - 0.7 * exp(-dot(wq, wq) * 1.6);
  float mask = top * mix(0.55, 1.0, sides) * words;
  vec3 col = (metal * (1.0 - 0.45 * min(Tc, 1.0)) * mask + ramp(Tc) * Tc * (0.4 + 0.6 * mask)) * uIn;

  col += (hash(frag + fract(uT * 3.1) * 91.0) - 0.5) * 0.02;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

function cssColor(name: string): number[] {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
  const h = v.length === 3 ? v.split('').map((c) => c + c).join('') : v;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return [1, 0.8, 0.5];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export default function MoltenHero() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ghostRef = useRef<SVGSVGElement>(null);
  const router = useRouter();

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ghost = ghostRef.current;

    // تحققنا فقط من العناصر الأساسية (الخلفية والشعار) بعد إزالة البحث
    if (!stage || !canvas || !ghost) return;

    const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) { canvas.style.display = 'none'; return; }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); return null; }
      return sh;
    };

    const v = compile(gl.VERTEX_SHADER, VERT);
    const f = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) { canvas.style.display = 'none'; return; }

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = 'none'; return; }

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U: Record<string, WebGLUniformLocation | null> = {};
    ['uRes', 'uT', 'uIn', 'uP', 'uPon', 'uBend', 'uTrail', 'uCast', 'uCastOn', 'uRelief', 'uHeat', 'uCool', 'uSeams', 'uGold', 'uEmber', 'uDeep']
      .forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    gl.uniform3fv(U.uGold, cssColor('--gold'));
    gl.uniform3fv(U.uEmber, cssColor('--ember'));
    gl.uniform3fv(U.uDeep, cssColor('--deep'));

    let W = 1, H = 1, S = 1;
    const st = { t: 0, in: REDUCED ? 1 : 0, glow: 0.3, cast: 0 };
    const ptr = { x: -0.3, y: -0.3, tx: -0.3, ty: -0.3, on: 0.3, ton: 0.3, vx: 0, vy: 0, last: -9 };
    const bend = { x: 0, y: 0, vx: 0, vy: 0 };
    const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, age: 0, amp: 0 }));
    const trailData = new Float32Array(TRAIL * 4);
    let nextSpot = 0;
    let lastSpot = { x: 9, y: 9 };
    const cast = { x: 0, y: 0, r: 0, on: 0 };
    let aimed = false;
    let now = 0;
    let visible = true;

    const toField = (x: number, y: number) => ({ x: (x - W / 2) / S, y: -(y - H / 2) / S });
    
    const resize = () => {
      W = stage.clientWidth;
      H = stage.clientHeight;
      S = Math.min(W, H);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * Math.max(0.3, Math.min(1, QUALITY));
      const w = Math.max(1, Math.round(W * dpr));
      const h = Math.max(1, Math.round(H * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      if (REDUCED || !visible) draw();
    };

    const spot = (x: number, y: number, amp: number) => {
      const d = trail[nextSpot];
      nextSpot = (nextSpot + 1) % TRAIL;
      d.x = x;
      d.y = y;
      d.age = 0;
      d.amp = amp;
    };

    const aimAt = (x: number, y: number) => {
      const p = toField(x, y);
      ptr.tx = p.x;
      ptr.ty = p.y;
      ptr.ton = 1;
      ptr.last = now;
      aimed = true;
    };

    const draw = () => {
      for (let i = 0; i < TRAIL; i++) {
        const d = trail[i];
        trailData[i * 4] = d.x;
        trailData[i * 4 + 1] = d.y;
        trailData[i * 4 + 2] = d.age;
        trailData[i * 4 + 3] = d.amp;
      }
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uT, st.t);
      gl.uniform1f(U.uIn, st.in);
      gl.uniform2f(U.uP, ptr.x, ptr.y);
      gl.uniform1f(U.uPon, ptr.on);
      gl.uniform2f(U.uBend, bend.x * BEND, bend.y * BEND);
      gl.uniform4fv(U.uTrail, trailData);
      gl.uniform3f(U.uCast, cast.x, cast.y, cast.r);
      gl.uniform1f(U.uCastOn, cast.on);
      gl.uniform1f(U.uRelief, RELIEF);
      gl.uniform1f(U.uHeat, HEAT);
      gl.uniform1f(U.uCool, 3 / Math.max(0.3, COOL));
      gl.uniform1f(U.uSeams, SEAMS);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const frame = (time: number, dtMs: number) => {
      if (!visible || document.hidden) return;
      const dt = Math.min(dtMs / 1000, 1 / 30);
      st.t += dt * FLOW;
      now = time;

      if (!aimed || now - ptr.last > 2.5) {
        ptr.tx = Math.sin(time * 0.21) * 0.42;
        ptr.ty = -0.3 + Math.sin(time * 0.33) * 0.05;
        ptr.ton = 0.3;
      }
      const px = ptr.x;
      const py = ptr.y;
      const k = 1 - Math.exp(-dt * 9);
      ptr.x += (ptr.tx - ptr.x) * k;
      ptr.y += (ptr.ty - ptr.y) * k;
      ptr.on += (ptr.ton - ptr.on) * (1 - Math.exp(-dt * 3));
      const kv = 1 - Math.exp(-dt * 12);
      ptr.vx += ((ptr.x - px) / dt - ptr.vx) * kv;
      ptr.vy += ((ptr.y - py) / dt - ptr.vy) * kv;

      let bx = ptr.vx * 0.5;
      let by = ptr.vy * 0.5;
      const bl = Math.hypot(bx, by);
      if (bl > 1.2) { bx *= 1.2 / bl; by *= 1.2 / bl; }
      bend.vx += ((bx - bend.x) * 60 - bend.vx * 8.5) * dt;
      bend.vy += ((by - bend.y) * 60 - bend.vy * 8.5) * dt;
      bend.x += bend.vx * dt;
      bend.y += bend.vy * dt;

      const speed = Math.hypot(ptr.vx, ptr.vy);
      if (ptr.ton > 0.9) {
        const dx = ptr.x - lastSpot.x;
        const dy = ptr.y - lastSpot.y;
        if (dx * dx + dy * dy > 0.0009) {
          spot(ptr.x, ptr.y, Math.min(1, 0.32 + speed * 0.35));
          lastSpot = { x: ptr.x, y: ptr.y };
        }
      }
      for (const d of trail) {
        if (d.amp > 0) {
          d.age += dt;
          if (d.age > COOL * 2.2) d.amp = 0;
        }
      }

      const glowTo = 0.26 + Math.min(0.74, ptr.on * 0.3 + speed * 0.35);
      st.glow += (glowTo - st.glow) * (1 - Math.exp(-dt * 4));
      draw();
      stage.style.setProperty('--lg', st.glow.toFixed(3));
    };

    resize();
    window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(stage);
    }

    if (REDUCED) {
      st.t = 14;
      ptr.x = -0.22; ptr.y = -0.3; ptr.on = 1;
      [[-0.3, -0.33, 0.9, 0.6], [-0.2, -0.29, 1, 0.3], [-0.1, -0.32, 0.8, 0.9]].forEach((s) => {
        spot(s[0], s[1], s[2]);
        trail[(nextSpot + TRAIL - 1) % TRAIL].age = s[3];
      });
      st.glow = 0.75;
      draw();
      gsap.to(canvas, { opacity: 1, duration: 0.8 });
      return;
    }

    gsap.ticker.add(frame);

    // إظهار الـ Canvas فقط، وترك النصوص تظهر مباشرة لضمان وضوحها
    gsap.to(canvas, { opacity: 1, duration: 0.6, ease: 'power1.out' });
    gsap.fromTo(st, { in: 0 }, { in: 1, duration: 1.8, ease: 'power2.out' });

    const onPointerMove = (e: PointerEvent) => {
      const s = stage.getBoundingClientRect();
      aimAt(e.clientX - s.left, e.clientY - s.top);
    };
    const onPointerDown = (e: PointerEvent) => {
      const s = stage.getBoundingClientRect();
      aimAt(e.clientX - s.left, e.clientY - s.top);
      spot(ptr.tx, ptr.ty, 1.4);
    };
    const onPointerLeave = () => { aimed = false; };

    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointerleave', onPointerLeave);

    return () => {
      gsap.ticker.remove(frame);
      window.removeEventListener('resize', resize);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointerleave', onPointerLeave);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(v);
      gl.deleteShader(f);
    };
  }, []);

  return (
    <div ref={stageRef} className={styles.moltenStage} data-stage>
      <canvas ref={canvasRef} className={styles.canvas} data-melt aria-hidden="true" />
      <span className={styles.veil} aria-hidden="true" />
      <span className={styles.grain} aria-hidden="true" />

      <header className={styles.top} data-in>
        <span className={styles.brand}>
          <svg className={styles.brandMark} viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 2.2c3.1 3.6 5.4 6.6 5.4 9.6a5.4 5.4 0 0 1-10.8 0c0-3 2.3-6 5.4-9.6z" />
            <path className={styles.brandCut} d="M6.2 12.4c1.3.8 2.5 1.1 3.8 1.1s2.5-.3 3.8-1.1" />
          </svg>
          <span>زينة</span>
        </span>
      </header>

      <section className={styles.hero}>
        <div className={styles.content}>
          <p className={styles.pill} data-in>
            <span className={styles.pillTag}>جديد</span>
            <span className={styles.pillText}>اكتشف عالم الأناقة</span>
          </p>
          <h1 className={styles.title} data-in>
            فخامة <br /> تصل إليك
          </h1>
          <p className={styles.line} data-in>
            وجهتك الأولى للعطور والمكياج والأكسسوارات الفاخرة.
          </p>
        </div>

        <div className={styles.logoWrap}>
          <OptimizedImage
            src="/شعار هيرو زينة ستور للهيرو بالوان غامقة .png"
            alt="زينة"
            width={600}
            height={300}
            priority
            className={styles.heroLogo}
          />
        </div>
      </section>

      <svg ref={ghostRef} className={styles.ghost} viewBox="0 0 20 20" aria-hidden="true">
        <path d="M4 2.5v13.2l3.5-3.3 2.4 5.3 2.3-1-2.4-5.2 4.8-.2z" />
      </svg>
    </div>
  );
}