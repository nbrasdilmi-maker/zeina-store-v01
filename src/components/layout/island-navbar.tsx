"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AUTH_CHANGED_EVENT, readAnyUser } from "@/lib/client-session";
import { OptimizedImage } from "@/components/ui/optimized-image";
import {
  LayoutGrid,
  Tag,
  Clock3,
  FileText,
  Mail,
  Menu,
  ShoppingCart,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { NavbarSearch } from "@/components/search/navbar-search";
import styles from "./island-navbar.module.css";

/** زينة ستور — شريط ديناميكي فاخر مبني داخل إطار العمل، بنفس روح المكوّن المرجعي */
const LINKS: ReadonlyArray<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/", label: "الرئيسية", icon: LayoutGrid },
  { href: "/products", label: "المنتجات", icon: Tag },
  { href: "/categories", label: "الفئات", icon: Clock3 },
  { href: "/about", label: "عن المتجر", icon: FileText },
  { href: "/contact", label: "تواصل معنا", icon: Mail },
];

type Mode = "wide" | "compact" | "open";

export function IslandNavbar() {
  const shapeRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("wide");
  const [loggedIn, setLoggedIn] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const syncUser = () => setLoggedIn(Boolean(readAnyUser()));
    syncUser();
    window.addEventListener("storage", syncUser);
    window.addEventListener("focus", syncUser);
    // نفس التبويب: حدث تغيّر الهوية المحلي يزامن الزر فوراً (دخول/خروج).
    window.addEventListener(AUTH_CHANGED_EVENT, syncUser);
    return () => {
      window.removeEventListener("storage", syncUser);
      window.removeEventListener("focus", syncUser);
      window.removeEventListener(AUTH_CHANGED_EVENT, syncUser);
    };
  }, []);

  const openAuth = () => {
    // فتح النافذة مباشرة عبر حدث محلي — بدون انتقال صفحة ولا شاشة تحميل.
    // الصفحات التي تستمع للحدث تمنعه (preventDefault)؛ وإن لم يستمع أحد
    // (صفحات بلا نافذة دخول خاصة) ننتقل للرئيسية بطلب فتحها ?auth=login.
    const handled = window.dispatchEvent(
      new CustomEvent("zeina:open-auth", { cancelable: true }),
    );
    if (handled) router.push("/?auth=login");
  };
  const openDashboard = () => {
    window.location.href = "/?view=dashboard";
  };

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setMode((current) => (current === "open" ? current : y > 80 ? "compact" : "wide"));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const shape = shapeRef.current;
    if (!shape) return;
    const target =
      mode === "wide"
        ? { width: "min(1080px, calc(100% - 24px))", height: 60, borderRadius: 18 }
        : mode === "open"
          ? { width: "min(420px, calc(100% - 24px))", height: 260, borderRadius: 26 }
          : { width: "min(300px, calc(100% - 24px))", height: 42, borderRadius: 21 };
    gsap.to(shape, { ...target, duration: 0.55, ease: "power3.out", overwrite: "auto" });
  }, [mode]);

  const navLinks = (className: string, iconSize: number, iconFirst = false) =>
    LINKS.map((link) => (
      <Link key={link.href} href={link.href} className={className}>
        {iconFirst && <link.icon size={iconSize} strokeWidth={1.8} aria-hidden="true" />}
        <span>{link.label}</span>
        {!iconFirst && <link.icon size={iconSize} strokeWidth={1.8} aria-hidden="true" />}
      </Link>
    ));

  return (
    <header className={styles.top}>
      <div
        ref={shapeRef}
        className={`${styles.shape} ${mode === "compact" ? styles.compact : ""}`}
        onMouseEnter={() => mode === "compact" && setMode("open")}
        onMouseLeave={() => mode === "open" && setMode("compact")}
      >
        {mode === "wide" && (
          <div className={styles.wide}>
            <Link href="/" className={styles.brand} aria-label="زينة ستور">
              <OptimizedImage
                src="/zeina-logo-header.webp"
                alt="زينة"
                width={600}
                height={200}
                sizes="120px"
                loading="eager"
                className={styles.logo}
              />
            </Link>
            <nav className={styles.links}>{navLinks(styles.link, 15)}</nav>
            <div className={styles.actions}>
              <NavbarSearch triggerClassName={styles.iconBtn} />
              <Link href="/cart" className={styles.iconBtn} aria-label="السلة">
                <ShoppingCart size={17} strokeWidth={1.8} aria-hidden="true" />
              </Link>
              {loggedIn ? (
                <button type="button" className={styles.iconBtn} aria-label="لوحة التحكم" onClick={openDashboard}>
                  <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button type="button" className={styles.iconBtn} aria-label="تسجيل الدخول" onClick={openAuth}>
                    <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.authText} onClick={openAuth}>تسجيل الدخول</button>
                </>
              )}
            </div>
          </div>
        )}

        {mode === "compact" && (
          <div className={styles.compactRow}>
            <NavbarSearch triggerClassName={styles.compactSearch} />
            <a href="/" className={styles.compactBtn} aria-label="الصفحة الرئيسية">
              <span>الرئيسية</span>
              <LayoutGrid size={17} strokeWidth={1.8} aria-hidden="true" />
            </a>
            <button
              type="button"
              className={styles.compactSearch}
              aria-label="القائمة"
              onClick={() => setMode("open")}
            >
              <Menu size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        )}

        {mode === "open" && (
          <div className={styles.openPanel}>
            <div className={styles.openSearchRow}>
              <NavbarSearch
                triggerClassName={styles.openSearch}
                label="ابحث في المتجر…"
              />
            </div>
            <nav className={styles.openGrid}>{navLinks(styles.openLink, 16, true)}</nav>
            <div className={styles.openFoot}>
              {loggedIn ? (
                <button type="button" className={styles.openSignin} onClick={openDashboard}>لوحة التحكم</button>
              ) : (
                <button type="button" className={styles.openSignin} onClick={openAuth}>تسجيل الدخول</button>
              )}
              <Link href="/products" className={styles.openCta}>تسوق الآن</Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
