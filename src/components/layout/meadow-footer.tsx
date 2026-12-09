"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import Link from "next/link";
import { OptimizedImage } from "@/components/ui/optimized-image";
import styles from "./meadow-footer.module.css";
import { Instagram, Facebook } from "lucide-react"; // استيراد أيقونات السوشيال ميديا

const QUICK_LINKS = [
  { href: "/", label: "الرئيسية" },
  { href: "/products", label: "المنتجات" },
  { href: "/categories", label: "الفئات" },
  { href: "/about", label: "عن المتجر" },
  { href: "/contact", label: "تواصل معنا" },
];

const HELP_LINKS = [
  { href: "/policies?tab=shipping", label: "سياسة الشحن والتوصيل" },
  { href: "/policies?tab=returns", label: "الإرجاع والاستبدال" },
  { href: "/policies?tab=faq", label: "الأسئلة الشائعة" },
  { href: "/policies?tab=terms", label: "الشروط والأحكام" },
  { href: "/policies?tab=privacy", label: "سياسة الخصوصية" },
];

const LEGAL_LINKS = [
  { href: "/policies?tab=privacy", label: "الخصوصية" },
  { href: "/policies?tab=terms", label: "الشروط" },
  { href: "/policies?tab=faq", label: "المساعدة" },
];

export function MeadowFooter() {
  const rootRef = useRef<HTMLElement>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const year = useMemo(() => new Date().getFullYear(), []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = root.querySelectorAll<HTMLElement>("[data-reveal]");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      items,
      { opacity: 0, y: 18 },
      {
        opacity: 1,
        y: 0,
        duration: 0.6,
        stagger: 0.07,
        ease: "power2.out",
      },
    );
  }, []);

  const subscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setNote({ text: "يرجى إدخال بريد إلكتروني صحيح", ok: false });
      return;
    }
    setNote({ text: "شكراً لكِ! سنرسل لكِ جديد زينة.", ok: true });
    setEmail("");
  };

  return (
    <footer ref={rootRef} className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          {/* قسم النشرة البريدية وأيقونات السوشيال ميديا */}
          <div data-reveal>
            <div className={styles.eyebrow}>
              <OptimizedImage
                src="/zeina-logo-footer.webp"
                alt="زينة"
                width={600}
                height={200}
                sizes="292px"
                className={styles.footerLogo}
              />
            </div>
            <h2 className={styles.title}>جديدنا في بريدكِ</h2>
            <p className={styles.lede}>
              عروض ومجموعات جديدة من العطور والمكياج والأكسسوارات الفاخرة —
              رسالة واحدة كل شهر، بلا إزعاج.
            </p>
            <form className={styles.field} onSubmit={subscribe} noValidate>
              <input
                className={styles.input}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="بريدكِ الإلكتروني"
                aria-label="البريد الإلكتروني"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="submit" className={styles.send}>
                اشتركي
              </button>
            </form>
            <p
              className={`${styles.note} ${note ? (note.ok ? styles.noteOk : styles.noteError) : ""}`}
              aria-live="polite"
            >
              {note?.text || "لا رسائل مزعجة — يمكنكِ إلغاء الاشتراك في أي وقت."}
            </p>
            
            {/* أيقونات السوشيال ميديا تحت النشرة */}
            <div className={styles.socialIcons}>
              <a href="https://www.instagram.com/zeinabeautyco" target="_blank" rel="noopener noreferrer" aria-label="إنستغرام">
                <Instagram />
              </a>
              <a href="https://www.tiktok.com/@zeinabeautyco" target="_blank" rel="noopener noreferrer" aria-label="تيك توك">
                {/* أيقونة تيك توك تقريبية أو يمكنك استبدالها بأيقونة SVG دقيقة */}
                <svg viewBox="0 0 24 24"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>
              </a>
              <a href="https://www.facebook.com/zeinabeautyco" target="_blank" rel="noopener noreferrer" aria-label="فيسبوك">
                <Facebook />
              </a>
            </div>
          </div>

          {/* الأعمدة الثلاثة */}
          <div className={styles.cols}>
            {/* العمود الأول: تسوقي */}
            <div data-reveal>
              <h3 className={styles.head}>روابط سريعة</h3>
              <ul className={styles.list}>
                {QUICK_LINKS.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={styles.link}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* العمود الثاني: خدمة العملاء */}
            <div data-reveal>
              <h3 className={styles.head}>خدمة العملاء</h3>
              <ul className={styles.list}>
                {HELP_LINKS.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={styles.link}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* العمود الثالث: تواصل معنا */}
            <div data-reveal>
              <h3 className={styles.head}>تواصل معنا</h3>
              <ul className={styles.contact}>
                <li className={styles.contactItem}>
                  <span className={styles.contactIcon} aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>
                  </span>
                  <span>
                    <span className={styles.contactLabel}>اتصل بنا</span>
                    <a className={styles.contactValue} href="https://wa.me/967780655615" target="_blank" rel="noopener noreferrer" dir="ltr">+967 780 655 615</a>
                  </span>
                </li>
                <li className={styles.contactItem}>
                  <span className={styles.contactIcon} aria-hidden="true">
                    <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
                  </span>
                  <span>
                    <span className={styles.contactLabel}>البريد الإلكتروني</span>
                    <a className={styles.contactValue} href="mailto:zeinabeautyco@gmail.com" dir="ltr">zeinabeautyco@gmail.com</a>
                  </span>
                </li>
                <li className={styles.contactItem}>
                  <span className={styles.contactIcon} aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>
                  </span>
                  <span>
                    <span className={styles.contactLabel}>العنوان</span>
                    <span className={styles.contactValue}>صنعاء — باب السلام الرئيسي — جوار الأكوج للصرافة
                    </span>
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className={styles.legal} data-reveal>
          <div style={{ display: "flex", alignItems: "center", gap: ".7rem", flexWrap: "wrap" }}>
            <span className={styles.brandline}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c0-6-.6-10.5-3.2-14.8"/><path d="M12 21c.3-5 2.2-9 6-12"/><path d="M12 21c-1-3.4-3-6-6.2-7.2"/></svg>
              زينة
            </span>
            <span className={styles.copy}>© {year} زينة. جميع الحقوق محفوظة.</span>
            <span className={styles.developer}>
              تطوير:{" "}
              <a
                href="https://wa.me/967776668662"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="التواصل مع المطور محمد ابراهيم الديلمي عبر واتساب"
              >
                محمد ابراهيم الديلمي
              </a>
            </span>
          </div>
          <nav className={styles.small} aria-label="روابط قانونية">
            {LEGAL_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={styles.smallLink}>{l.label}</Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}