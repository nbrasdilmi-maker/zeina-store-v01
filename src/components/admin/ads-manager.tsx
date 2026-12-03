"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image as ImageIcon,
  Megaphone,
  Package,
  RefreshCw,
  Newspaper,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { luxuryToast as toast } from "@/components/shared/luxury-toaster";
import { fetchWithAuth } from "@/lib/api-client";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";
import { BannersPanel, type BannerItem } from "./ads/banners-panel";
import { PromosPanel, type PromoItem } from "./ads/promos-panel";
import { BundlesPanel, type BundleItem } from "./ads/bundles-panel";
import { TickerPanel } from "./ads/ticker-panel";
import { NewArrivalsPanel } from "./ads/new-arrivals-panel";
import styles from "./ads/ads-manager.module.css";

type Tab = "banners" | "promos" | "bundles" | "ticker" | "new-arrivals";

interface TickerEntry {
  id: string;
  text: string;
  targetType: string | null;
  targetId: string | null;
  isActive: boolean;
  order: number;
}

export function AdsManager() {
  const [tab, setTab] = useState<Tab>("banners");
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [promos, setPromos] = useState<PromoItem[]>([]);
  const [bundles, setBundles] = useState<BundleItem[]>([]);
  const [ticker, setTicker] = useState<TickerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [bannerRes, promoRes, bundleRes, tickerRes] = await Promise.all([
        fetchWithAuth("/api/banners?all=true", { cache: "no-store" }),
        fetchWithAuth("/api/advertisements?all=true", { cache: "no-store" }),
        fetchWithAuth("/api/bundles?all=true", { cache: "no-store" }),
        fetchWithAuth("/api/news-ticker?all=true", { cache: "no-store" }),
      ]);
      if (bannerRes.ok) {
        const data = await bannerRes.json();
        setBanners(data.banners || []);
      } else {
        setBanners([]);
      }
      if (promoRes.ok) {
        const data = await promoRes.json();
        setPromos(data.advertisements || []);
      } else {
        setPromos([]);
      }
      if (bundleRes.ok) {
        const data = await bundleRes.json();
        setBundles(data.offers || []);
      } else {
        setBundles([]);
      }
      if (tickerRes.ok) {
        const data = await tickerRes.json();
        setTicker(data.entries || []);
      } else {
        setTicker([]);
      }
    } catch {
      setBanners([]);
      setPromos([]);
      setBundles([]);
      setTicker([]);
      if (!silent) toast.error("خطأ", "تعذّر جلب بيانات واجهة المتجر");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // التحديث اللحظي تلقائي وأساسي ودائم داخل هذه اللوحة.
  useEffect(() => {
    void Promise.resolve().then(() => void load(true));
    const unsubscribe = subscribeToChannel(
      CHANNELS.PUBLIC,
      "store:updated",
      () => void load(true),
    );
    const interval = window.setInterval(() => void load(true), 45_000);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, [load]);

  const stats = useMemo(
    () => ({
      banners: banners.length,
      activeBanners: banners.filter((banner) => banner.isActive).length,
      promos: promos.length,
      activePromos: promos.filter((ad) => ad.isActive).length,
      bundles: bundles.filter((offer) => !offer.archived).length,
    }),
    [banners, promos, bundles],
  );

  if (loading) {
    return <div className={styles.empty}>جارٍ تحميل واجهة المتجر…</div>;
  }

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.mesh} aria-hidden="true"><span /><span /></div>
        <div className={styles.heroBody}>
          <div>
            <h2 className={styles.heroTitle}>إدارة واجهة المتجر والإعلانات</h2>
            <p className={styles.heroSubtitle}>
              تحكّم بالبنرات والإعلانات التي يراها العملاء. كل تغيير يصل للمتجر فوراً وبشكل لحظي.
            </p>
          </div>
          <div className={styles.heroMeta}>
            <span className={styles.metaChip}>
              بنرات <strong>{stats.banners}</strong> · نشطة <strong>{stats.activeBanners}</strong>
            </span>
            <span className={styles.metaChip}>
              إعلانات <strong>{stats.promos}</strong> · نشطة <strong>{stats.activePromos}</strong>
            </span>
            <span className={styles.metaChip}>
              عروض جماعية <strong>{stats.bundles}</strong>
            </span>
            <span className={`${styles.metaChip} ${styles.liveChip}`}>
              <span className={styles.liveDot} aria-hidden="true" />
              لحظي
            </span>
            <Button
              type="button"
              className={styles.ghostBtn}
              onClick={() => {
                void load(true);
                window.dispatchEvent(new Event("zeina:refresh-store"));
              }}
              disabled={refreshing}
            >
              <RefreshCw className={`ml-2 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              تحديث
            </Button>
          </div>
        </div>
      </section>

      <nav className={styles.tabs} aria-label="أقسام واجهة المتجر">
        <button
          type="button"
          className={`${styles.tab} ${tab === "banners" ? styles.tabActive : ""}`}
          onClick={() => setTab("banners")}
          aria-current={tab === "banners" ? "page" : undefined}
        >
          <ImageIcon className="ml-2 h-4 w-4" aria-hidden="true" />
          البنرات الرئيسية
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "promos" ? styles.tabActive : ""}`}
          onClick={() => setTab("promos")}
          aria-current={tab === "promos" ? "page" : undefined}
        >
          <Megaphone className="ml-2 h-4 w-4" aria-hidden="true" />
          الإعلانات الترويجية
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "bundles" ? styles.tabActive : ""}`}
          onClick={() => setTab("bundles")}
          aria-current={tab === "bundles" ? "page" : undefined}
        >
          <Package className="ml-2 h-4 w-4" aria-hidden="true" />
          العروض الجماعية
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "ticker" ? styles.tabActive : ""}`}
          onClick={() => setTab("ticker")}
          aria-current={tab === "ticker" ? "page" : undefined}
        >
          <Newspaper className="ml-2 h-4 w-4" aria-hidden="true" />
          شريط الإعلانات
        </button>
        <button
          type="button"
          className={`${styles.tab} ${tab === "new-arrivals" ? styles.tabActive : ""}`}
          onClick={() => setTab("new-arrivals")}
          aria-current={tab === "new-arrivals" ? "page" : undefined}
        >
          <Sparkles className="ml-2 h-4 w-4" aria-hidden="true" />
          وصل حديثاً
        </button>
      </nav>

      {tab === "banners" && <BannersPanel banners={banners} onRefresh={load} />}
      {tab === "promos" && <PromosPanel promos={promos} onRefresh={load} />}
      {tab === "bundles" && <BundlesPanel offers={bundles} onRefresh={load} />}
      {tab === "ticker" && <TickerPanel entries={ticker} onRefresh={load} />}
      {tab === "new-arrivals" && <NewArrivalsPanel />}
    </div>
  );
}
