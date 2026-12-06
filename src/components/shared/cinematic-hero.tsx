"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import styles from "./cinematic-hero.module.css";

/** زينة ستور — هيرو سينمائي بنظام أغصان الزيتون الكامل من المرجع المعتمد */
const SLIDES = [
  { title: "اكتشف عالم الأناقة", description: "وجهتك الأولى للعطور والمكياج والأكسسوارات الفاخرة", cta: "تسوق الآن", note: "عطور ومكياج وأكسسوارات فاخرة — توصيل لجميع المحافظات" },
  { title: "عطور تترك أثراً", description: "مختارات فاخرة من العطور الأصلية بضمان الجودة والأصالة", cta: "تصفح العطور", note: "تشكيلة مختارة بعناية لكل مناسبة" },
  { title: "فخامة تصل إليك", description: "توصيل آمن وسريع لجميع محافظات الجمهورية اليمنية", cta: "تسوق الآن", note: "اطلبي الآن وتابعي طلبك خطوة بخطوة" },
] as const;

const NL = 30;
const NS = 6;
const BREEZE = 1;
const GUST = 1;
const STIFFNESS = 16;
const DAMPING = 1.8;
const FLUTTER = 1;
const SOFTNESS = 1;
const SUN = 1;
const FOLLOW = 0.05;
const GRAIN = 0.012;

const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";
const FRAG = `
precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec2 uSun;uniform vec2 uWin;
uniform float uShear;uniform float uLight;uniform float uCurtain;uniform float uBillow;uniform float uGrain;
uniform vec4 uLeaf[${NL}];uniform vec4 uLeafB[${NL}];uniform vec4 uStem[${NS}];uniform vec2 uStemB[${NS}];
uniform vec3 uShade;uniform vec3 uSunC;uniform vec3 uCool;uniform vec3 uFringe;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float plaster(vec2 p){return noise(p*.018)*.55+noise(p*.05+7.3)*.3+noise(p*.16+3.1)*.15;}
float sdBox(vec2 q,vec2 b){vec2 d=abs(q)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
void main(){
  vec2 p=gl_FragCoord.xy/uDpr;p.y=uRes.y-p.y;p-=uRes*.5;
  vec2 q=p-uSun;q.x-=q.y*uShear;
  float pen=10.+.016*uWin.x;
  float sd=sdBox(q,uWin);
  float patch=1.-smoothstep(-pen,pen,sd);
  float mull=1.-smoothstep(9.-pen*.5,9.+pen*.5,abs(q.x-uWin.x*.34));
  float tran=1.-smoothstep(8.-pen*.5,8.+pen*.5,abs(q.y+uWin.y*.52));
  patch*=(1.-mull)*(1.-tran);
  float wave=sin(q.y*.011+uTime*.7)*7.*(.4+uBillow)+sin(q.y*.027-uTime*1.1)*2.5*uBillow;
  float edge=-uWin.x*.42+uCurtain+wave;
  float inC=1.-smoothstep(edge-2.,edge+2.,q.x);
  float fx=q.x+sin(q.y*.006+uTime*.5)*10.*(.5+uBillow);
  float folds=.5+.5*sin(fx*.052+1.3)*.7+.15*sin(fx*.13+.4);
  float weave=(noise(q*vec2(.9,.35))-.5)*.05;
  float hem=exp(-pow((q.x-edge+3.)/2.2,2.))*.25;
  float curtain=mix(1.,.26+.62*folds+weave*1.4,inC)-hem*1.4;
  float S=0.;
  for(int i=0;i<${NL};i++){
    vec4 L=uLeaf[i];vec4 B=uLeafB[i];
    if(L.w<1.)continue;
    vec2 dir=vec2(cos(L.z),sin(L.z));
    vec2 d=p-L.xy;
    vec2 c=d-dir*L.w*.5;
    if(dot(c,c)>pow(L.w*.5+B.x+B.y*2.5,2.))continue;
    float u=dot(d,dir);
    float v=dot(d,vec2(-dir.y,dir.x));
    v-=B.w*u*(L.w-u)/L.w;
    float t=u/L.w;
    float hw=B.x*pow(max(0.,4.*t*(1.-t)),.75);
    float dist=t<0.?length(vec2(u,v)):(t>1.?length(vec2(u-L.w,v)):abs(v)-hw);
    float cov=1.-smoothstep(-B.y,B.y,dist);
    S=max(S,cov*B.z);
  }
  for(int i=0;i<${NS};i++){
    vec4 st=uStem[i];vec2 pa=p-st.xy;vec2 ba=st.zw-st.xy;
    float h=clamp(dot(pa,ba)/max(dot(ba,ba),1.),0.,1.);
    float dist=length(pa-ba*h)-uStemB[i].x;
    S=max(S,(1.-smoothstep(-uStemB[i].y,uStemB[i].y,dist))*.8);
  }
  float sun=patch*curtain*(1.-S)*uLight;
  float e=1.5;float h0=plaster(p);
  vec2 grad=vec2(plaster(p+vec2(e,0.))-h0,plaster(p+vec2(0.,e))-h0)/e;
  float relief=dot(grad,normalize(vec2(-.8,-.6)))*26.;
  vec3 col=uShade;
  col*=.97+.05*(1.-smoothstep(0.,1.,length(p/uRes-vec2(.15,-.1))));
  col=mix(col,mix(col,uCool,.32),S*patch);
  col*=1.0-.18*S*patch;
  col=mix(col,uSunC,clamp(sun,0.,1.));
  float fr=patch*(1.-patch)*4.;
  col=mix(col,uFringe,fr*.1*uLight);
  col+=uSunC*.045*exp(-max(sd,0.)/90.)*uLight;
  col*=1.+relief*(.008+.035*sun);
  col*=1.-.16*smoothstep(.35,.9,length(p/uRes));
  float n=hash(gl_FragCoord.xy+floor(uTime*24.)*17.31)-.5;
  col+=n*uGrain;
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

/**
 * محتوى الهيرو السينمائي (inner) — يُركَّب ثابتاً فوق أي خلفية هيرو
 * بنفس الأسلوب والمقاس والموضع، فيبقى مكانه عند تبديل الخلفية.
 */
export function CinematicHeroContent({
  slide,
  onPrev,
  onNext,
  onSelect,
}: {
  slide: number;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (index: number) => void;
}) {
  const current = SLIDES[slide % SLIDES.length];
  return (
    <>
      <div className={styles.inner}>
        <div className={styles.content}>
          <span className={styles.chip}><i aria-hidden="true" /> جديد · عطور ومكياج فاخر</span>
          <h1 className={styles.title}>{current.title}</h1>
          <p className={styles.lede}>{current.description}</p>
          <div className={styles.actions}>
            <Link href="/products" className={styles.btn}>
              <span aria-hidden="true">←</span>
              <span>{current.cta}</span>
            </Link>
            <a className={styles.ghost} href="https://wa.me/967780655615" target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true" /> تواصل معنا</a>
          </div>
          <p className={styles.note}>{current.note}</p>
        </div>
        <div className={styles.heroLogoWrap}>
          <OptimizedImage
            src="/zeina-hero-light.png"
            alt="زينة"
            width={700}
            height={350}
            sizes="(max-width: 899px) 60vw, 34vw"
            loading="eager"
            className={styles.heroLogo}
          />
        </div>
      </div>
      <div className={styles.arrows}>
        <button type="button" aria-label="السابق" onClick={onPrev}><ChevronRight size={20} /></button>
        <button type="button" aria-label="التالي" onClick={onNext}><ChevronLeft size={20} /></button>
      </div>
      <div className={styles.dots}>
        {SLIDES.map((s, i) => <button key={s.title} type="button" aria-label={s.title} className={i === slide ? styles.on : ""} onClick={() => onSelect(i)} />)}
      </div>
    </>
  );
}

export default function CinematicHero({
  slide: controlledSlide,
  onSlideChange,
  backgroundOnly = false,
}: {
  slide?: number;
  onSlideChange?: (next: number) => void;
  backgroundOnly?: boolean;
} = {}) {
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const btnRef = useRef<HTMLAnchorElement>(null);
  const wordsRef = useRef<HTMLSpanElement>(null);
  const shineRef = useRef<HTMLSpanElement>(null);
  const checkRef = useRef<SVGSVGElement>(null);
  const [internalSlide, setInternalSlide] = useState(0);
  const slide = controlledSlide ?? internalSlide;
  const setSlide = (updater: number | ((s: number) => number)) => {
    const next =
      typeof updater === "function"
        ? (updater as (s: number) => number)(slide)
        : updater;
    if (onSlideChange) onSlideChange(next);
    else setInternalSlide(next);
  };

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) { canvas.style.display = "none"; return; }

    const sh = (t: number, src: string) => {
      const s = gl.createShader(t);
      if (!s) return null;
      gl.shaderSource(s, src); gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { canvas.style.display = "none"; return; }
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = "none"; return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(al);
    gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    const U: Record<string, WebGLUniformLocation | null> = {};
    ["uRes","uDpr","uTime","uSun","uWin","uShear","uLight","uCurtain","uBillow","uGrain","uLeaf","uLeafB","uStem","uStemB","uShade","uSunC","uCool","uFringe"]
      .forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

    const C_SHADE = new Float32Array([0.76, 0.71, 0.62]);
    const C_SUN = new Float32Array([1, 0.965, 0.88]);
    const C_COOL = new Float32Array([0.55, 0.53, 0.52]);
    const C_FRINGE = new Float32Array([1, 0.66, 0.36]);

    const SPRIGS = [
      { x: 0.16, y: -0.04, a: 2.62, len: 0.95, n: 11, depth: 0.12, droop: 0.16, th: 0, vth: 0 },
      { x: 0.07, y: 0.16, a: 2.38, len: 0.7, n: 9, depth: 0.5, droop: 0.12, th: 0, vth: 0 },
      { x: -0.01, y: -0.06, a: 2.0, len: 0.55, n: 8, depth: 0.88, droop: -0.08, th: 0, vth: 0 },
    ];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const LEAVES: Array<{ sprig: number; at: number; side: number; spread: number; size: number; curve: number; ph: number; fq: number }> = [];
    SPRIGS.forEach((sp, k) => {
      for (let i = 0; i < sp.n; i++) {
        const tip = i === sp.n - 1;
        LEAVES.push({
          sprig: k,
          at: tip ? 1 : 0.14 + 0.84 * (i / (sp.n - 1)),
          side: tip ? 0 : (i % 2 ? 1 : -1),
          spread: 0.5 + rnd() * 0.32,
          size: 0.85 + rnd() * 0.3,
          curve: (rnd() - 0.5) * 0.18,
          ph: rnd() * 6.28,
          fq: 1.6 + rnd() * 1.8,
        });
      }
    });

    let W = 0, H = 0, M = 0, dpr = 1;
    const win = { x: 0, y: 0, w: 0, h: 0 };
    const measure = () => {
      W = stage.clientWidth; H = stage.clientHeight; M = Math.min(W, H);
      dpr = Math.min(window.devicePixelRatio || 1, W * H > 900000 ? 1 : 1.5);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      win.w = Math.min(W * 0.46, H * 0.62 + W * 0.12, 640);
      win.h = Math.min(H * 0.4, 420);
      win.x = W * 0.05;
      win.y = H * 0.03;
    };
    window.addEventListener("resize", measure);
    measure();

    const now = { light: 1, gust: 0, cloud: 0, intro: 0 };
    const sunPos = { x: 0, y: 0, vx: 0, vy: 0 };
    const sunGoal = { x: 0, y: 0 };
    const curtain = { b: 0, vb: 0 };
    let wind = 0, t = 0;
    let last: { x: number; ts: number } | null = null;
    const leafData = new Float32Array(NL * 4);
    const leafB = new Float32Array(NL * 4);
    const stemData = new Float32Array(NS * 4);
    const stemB = new Float32Array(NS * 2);

    const onMove = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left - W / 2;
      const y = e.clientY - r.top - H / 2;
      const ts = performance.now();
      if (last) {
        const dtp = Math.max(0.008, (ts - last.ts) / 1000);
        wind += gsap.utils.clamp(-3, 3, ((x - last.x) / dtp) * 0.0011);
      }
      last = { x, ts };
      sunGoal.x = -x * FOLLOW;
      sunGoal.y = -y * FOLLOW * 0.6;
    };
    stage.addEventListener("pointermove", onMove, { passive: true });
    stage.addEventListener("pointerdown", onMove, { passive: true });

    gsap.to(now, { intro: 1, duration: 1.6, ease: "power2.out" });
    const walk = gsap.timeline({ repeat: -1, repeatDelay: 0.6 });
    walk.to(now, { gust: 0.7 * GUST, duration: 0.6, ease: "sine.inOut" }, 1.1)
        .to(now, { gust: 0, duration: 1.4, ease: "sine.inOut" }, 1.7)
        .to(now, { cloud: 0.16, duration: 1.2, ease: "sine.inOut" }, 2.6)
        .to(now, { cloud: 0, duration: 1.3, ease: "sine.inOut" }, 3.8)
        .to({}, { duration: 0.1 }, 9.9);

    const frame = (_time: number, delta: number) => {
      const dt = Math.min(delta / 1000, 1 / 30);
      if (!reduced) t += dt;
      wind *= Math.exp(-dt * 1.6);
      const breeze = reduced ? 0 : BREEZE * (0.5 * Math.sin(t * 0.63) + 0.3 * Math.sin(t * 1.37 + 1.1) + 0.2 * Math.sin(t * 2.9 + 2.3));
      const force = breeze * 0.9 + now.gust * 2.4 + wind;
      const stir = Math.min(1.6, Math.abs(force) * 0.6 + 0.25);
      for (let s = 0; s < 2; s++) {
        const h = dt / 2;
        SPRIGS.forEach((sp, k) => {
          const gain = 0.06 * (1 + k * 0.35);
          const kst = STIFFNESS * (1 - k * 0.18);
          sp.vth += (-kst * sp.th - DAMPING * sp.vth + force * gain * kst * 0.4) * h;
          sp.th += sp.vth * h;
        });
        curtain.vb += (-9 * curtain.b - 2.4 * curtain.vb + force * 4) * h;
        curtain.b += curtain.vb * h;
        sunPos.vx += (60 * (sunGoal.x - sunPos.x) - 12 * sunPos.vx) * h;
        sunPos.vy += (60 * (sunGoal.y - sunPos.y) - 12 * sunPos.vy) * h;
        sunPos.x += sunPos.vx * h;
        sunPos.y += sunPos.vy * h;
      }
      const unit = Math.max(M, Math.min(W, H * 1.4));
      const ax = W / 2;
      const ay = Math.max(-H / 2, win.y - win.h * 0.55);
      const tips: Array<(f: number) => { x: number; y: number; a: number }> = [];
      let si = 0;
      SPRIGS.forEach((sp) => {
        const sx = ax + sp.x * unit, sy = ay + sp.y * unit;
        const ang = sp.a + sp.th, L = sp.len * unit;
        const cx = Math.cos(ang), cy = Math.sin(ang), px = -cy, py = cx;
        const at = (f: number) => ({
          x: sx + cx * L * f + px * L * sp.droop * f * f,
          y: sy + cy * L * f + py * L * sp.droop * f * f,
          a: ang + Math.atan(2 * sp.droop * f),
        });
        tips.push(at);
        const blur = (0.8 + sp.depth * 7) * SOFTNESS;
        const p0 = at(0), p1 = at(0.55), p2 = at(1);
        stemData.set([p0.x, p0.y, p1.x, p1.y], si * 4);
        stemB.set([1.5 + sp.depth * 1.4, blur * 0.6 + 0.5], si * 2); si++;
        stemData.set([p1.x, p1.y, p2.x, p2.y], si * 4);
        stemB.set([1.3 + sp.depth * 1.2, blur * 0.6 + 0.5], si * 2); si++;
      });
      LEAVES.forEach((lf, i) => {
        const sp = SPRIGS[lf.sprig];
        const base = tips[lf.sprig](lf.at);
        const flut = reduced ? 0 : Math.sin(t * lf.fq * (0.8 + stir * 0.6) + lf.ph) * 0.09 * FLUTTER * stir;
        const a = base.a + lf.side * lf.spread + flut;
        const len = unit * 0.13 * lf.size * (1 + sp.depth * 0.35) * (lf.side === 0 ? 0.95 : 1);
        const wid = len * 0.105;
        const blur = (0.8 + sp.depth * 7) * SOFTNESS;
        leafData.set([base.x, base.y, a, len * (0.98 + 0.02 * Math.sin(t * 2.1 + lf.ph))], i * 4);
        leafB.set([wid, blur, 0.98 - sp.depth * 0.25, lf.curve + flut * 0.4], i * 4);
      });
      stage.style.setProperty("--sx", (3 + sunPos.x * 0.06).toFixed(2) + "px");
      stage.style.setProperty("--sy", (4 + sunPos.y * 0.06).toFixed(2) + "px");
      gl.uniform2f(U.uRes, W, H);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uTime, t);
      gl.uniform2f(U.uSun, win.x + sunPos.x, win.y + sunPos.y);
      gl.uniform2f(U.uWin, win.w, win.h);
      gl.uniform1f(U.uShear, 0.36);
      gl.uniform1f(U.uLight, SUN * now.intro * now.light * (1 - now.cloud));
      gl.uniform1f(U.uCurtain, reduced ? 0 : curtain.b * 10);
      gl.uniform1f(U.uBillow, reduced ? 0 : Math.min(1.4, Math.abs(curtain.b) * 0.8 + stir * 0.3));
      gl.uniform1f(U.uGrain, GRAIN);
      gl.uniform4fv(U.uLeaf, leafData);
      gl.uniform4fv(U.uLeafB, leafB);
      gl.uniform4fv(U.uStem, stemData);
      gl.uniform2fv(U.uStemB, stemB);
      gl.uniform3fv(U.uShade, C_SHADE);
      gl.uniform3fv(U.uSunC, C_SUN);
      gl.uniform3fv(U.uCool, C_COOL);
      gl.uniform3fv(U.uFringe, C_FRINGE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gsap.ticker.add(frame);

    const press = () => {
      const btn = btnRef.current, words = wordsRef.current, shine = shineRef.current, check = checkRef.current;
      if (btn && shine) {
        gsap.timeline()
          .to(btn, { scale: 0.96, duration: 0.09, ease: "power2.out" })
          .to(btn, { scale: 1, duration: 0.8, ease: "elastic.out(1.1,0.42)" });
        gsap.fromTo(shine, { xPercent: -110 }, { xPercent: 110, duration: 0.9, ease: "power2.inOut", delay: 0.05 });
      }
      gsap.timeline().to(now, { gust: 1.6 * GUST, duration: 0.25, ease: "power2.out" }).to(now, { gust: 0, duration: 1.8, ease: "sine.inOut" });
      gsap.timeline().to(now, { light: 1.14, duration: 0.35, ease: "power2.out" }).to(now, { light: 1, duration: 1.6, ease: "sine.inOut" });
      if (words && words.textContent === SLIDES[slide].cta) {
        words.textContent = "تمت الإضافة إلى السلة";
        if (check) {
          check.style.display = "block";
          gsap.fromTo(check.querySelector("path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" });
        }
      }
    };

    const clickHandler = () => press();
    btnRef.current?.addEventListener("click", clickHandler);
    return () => {
      walk.kill();
      gsap.ticker.remove(frame);
      window.removeEventListener("resize", measure);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerdown", onMove);
      btnRef.current?.removeEventListener("click", clickHandler);
      gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
    };
  }, [slide]);

  return (
    <section ref={stageRef} className={styles.hero} aria-label="زينة ستور">
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      {!backgroundOnly && (
        <CinematicHeroContent
          slide={slide}
          onPrev={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)}
          onNext={() => setSlide((s) => (s + 1) % SLIDES.length)}
          onSelect={setSlide}
        />
      )}
    </section>
  );
}
