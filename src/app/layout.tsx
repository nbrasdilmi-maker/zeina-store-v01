import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { CartProvider } from "@/contexts/cart-context";
import { WishlistProvider } from "@/contexts/wishlist-context";
import { RealtimeListener } from "@/components/shared/pusher-listener";
import { LuxuryToasterProvider } from "@/components/shared/luxury-toaster";
import { ConfirmDialogProvider } from "@/components/shared/confirm-dialog";
import { SWRegistration } from "@/components/shared/sw-registration";
import { ThemeProvider } from "next-themes";
import { PwaInstallPrompt } from "@/components/shared/pwa-install-prompt";
import { GlobalBottomNav } from "@/components/layout/global-bottom-nav";
import { SessionRefresher } from "@/components/shared/session-refresher";
import { PermissionsLoader } from "@/components/shared/permissions-loader";
import { PushEnableButton } from "@/components/shared/push-enable-button";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  SITE_DESCRIPTION,
  SITE_LOCALE,
  SITE_NAME,
  SITE_TITLE,
  absoluteUrl,
  getSiteUrl,
  serializeJsonLd,
} from "@/lib/seo";

/* الخط الوحيد المعتمد في المتجر بالكامل: الجزيرة 360 (Regular 400 / Bold 700).
   المسار ../../ يبدأ من src/app/ إلى جذر المشروع حيث مجلد public/fonts. */
const alJazeera = localFont({
  src: [
    {
      path: "../../public/fonts/خط الجزيرة 360/AlJazeera360NewRegular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/خط الجزيرة 360/AlJazeera360NewBold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-aljazeera",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#3D3021", // لون الشريط العلوي ليناسب فخامة ترفة
  width: "device-width",
  initialScale: 1,
  // نسمح بالتكبير بإصبعين لتحسين الوصول وإمكانية القراءة.
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover", // يجعل المحتوى يملأ الشاشة بالكامل حتى خلف النتوء (Notch)
};

export const metadata: Metadata = {
  // يمنع تحذير metadataBase ويجعل روابط المشاركة صحيحة على localhost والإنتاج.
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "زينة",
    "متجر زينة",
    "أكسسوارات",
    "عطور",
    "أدوات تجميل",
    "تجميل",
    "اليمن",
    "Zeina Store",
  ],
  authors: [{ name: SITE_NAME }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: SITE_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: "/favicon-32x32.png",
    shortcut: "/favicon-16x16.png",
    apple: "/apple-touch-icon.png",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "apple-mobile-web-app-title": SITE_NAME,
  },
  openGraph: {
    type: "website",
    locale: SITE_LOCALE,
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: DEFAULT_OG_IMAGE_WIDTH,
        height: DEFAULT_OG_IMAGE_HEIGHT,
        alt: DEFAULT_OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE_NAME,
  alternateName: "Zeina Store",
  url: getSiteUrl(),
  logo: absoluteUrl("/zeina-logo-header.png"),
  contactPoint: [
    {
      "@type": "ContactPoint",
      telephone: "+967780655615",
      contactType: "customer service",
      areaServed: "YE",
      availableLanguage: ["ar"],
    },
  ],
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: getSiteUrl(),
  inLanguage: "ar",
  publisher: {
    "@type": "Organization",
    name: SITE_NAME,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/zeina-logo-header.png"),
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body
        className={`${alJazeera.variable} font-sans antialiased bg-background text-foreground`}
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
          storageKey="zeina-theme"
        >
        <CartProvider>
          <WishlistProvider>
              <LuxuryToasterProvider>
                <ConfirmDialogProvider>
                  <SWRegistration />
                  <SessionRefresher />
                  <PermissionsLoader />
                  <PushEnableButton />
                  <RealtimeListener />
                  {children}
                  {/* Keeps page content and the footer above the fixed mobile nav. */}
                  <div
                    aria-hidden
                    className="md:hidden"
                    style={{
                      height: "calc(4rem + env(safe-area-inset-bottom))",
                    }}
                  />
                  <GlobalBottomNav />
                  <PwaInstallPrompt />
                </ConfirmDialogProvider>
              </LuxuryToasterProvider>
          </WishlistProvider>
        </CartProvider>
        </ThemeProvider>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(organizationJsonLd),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(websiteJsonLd),
          }}
        />
        <Toaster />
      </body>
    </html>
  );
}
