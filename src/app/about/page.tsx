"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Sparkles, ShieldCheck, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OptimizedImage } from "@/components/ui/optimized-image";
import { IslandNavbar } from "@/components/layout/island-navbar";
import { MeadowFooter } from "@/components/layout/meadow-footer";
import { AuthModals } from "@/components/auth/auth-modals";
import { CartPanel } from "@/components/cart/cart-panel";
import { CheckoutDialog } from "@/components/checkout/checkout-dialog";
import { useCart } from "@/contexts/cart-context";
import { isGuestCheckoutEnabled } from "@/lib/client-session";

interface UserData {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  isVerified: boolean;
}

export default function AboutPage() {
  const [user, setUser] = useState<UserData | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'dashboard' | 'store'>('store');

  const { state: cartState, clearCart } = useCart();

  useEffect(() => {
    const savedUser = localStorage.getItem("user");
    if (savedUser) {
      const timeout = setTimeout(() => {
        setUser(JSON.parse(savedUser));
      }, 0);
      return () => clearTimeout(timeout);
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    setUser(null);
    setViewMode('dashboard');
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Navbar */}
      <IslandNavbar />

      {/* Auth Modals */}
      <AuthModals isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} defaultTab="login" />

      {/* Cart Panel */}
      <CartPanel
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        user={user}
        onCheckout={() => {
          setIsCartOpen(false);
          if (!user && !isGuestCheckoutEnabled()) {
            setIsAuthOpen(true);
            return;
          }
          setIsCheckoutOpen(true);
        }}
      />

      {/* Checkout Dialog */}
      <CheckoutDialog
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cartState.cart.items}
        userId={user?.id || ""}
        onSuccess={() => {
          clearCart();
        }}
      />

      {/* Main Content */}
      <main className="flex-1 pt-20 md:pt-24 pb-8">
        <div className="container mx-auto px-4 py-8">
          {/* Hero Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-16"
          >
            <h1 className="text-4xl md:text-5xl font-bold mb-4">عن متجر زينة</h1>
            <p className="text-xl text-[var(--muted-foreground)] max-w-2xl mx-auto">
              وجهتك الأولى للأكسسوارات وأدوات التجميل والعطور الفاخرة في اليمن
            </p>
          </motion.div>

          {/* Story Section */}
          <div className="grid md:grid-cols-2 gap-12 mb-16">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
            >
              <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden rounded-[22px] border border-[#C9A962]/35 bg-gradient-to-br from-[#FFFDF8] to-[#F8F2E8] p-8 shadow-[0_20px_55px_-30px_rgba(28,28,28,0.35)] md:min-h-[420px]">
                <span className="pointer-events-none absolute inset-2 rounded-[17px] border border-[#C9A962]/20" />
                <span className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#D6B36A]/10 blur-3xl" />
                <OptimizedImage
                  src="/zeina-hero-light.png"
                  alt="شعار زينة للعطور والتجميل"
                  width={520}
                  height={420}
                  sizes="(max-width: 767px) 100vw, 50vw"
                  className="relative z-10 h-auto max-h-[340px] w-full max-w-md object-contain drop-shadow-[0_8px_24px_rgba(28,28,28,0.12)]"
                />
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 }}
              className="flex flex-col justify-center"
            >
              <h2 className="text-3xl font-bold mb-4">قصتنا</h2>
              <p className="text-gray-600 leading-relaxed mb-4">
                بدأت زينة كحلم بسيط: تقديم منتجات تجميل وعطور فاخرة للمرأة اليمنية بأسعار مناسبة وجودة عالية.
              </p>
              <p className="text-gray-600 leading-relaxed">
                نحن نؤمن بأن كل امرأة تستحق أن تشعر بالجمال والأناقة، ولهذا نسعى دائماً لتوفير أفضل المنتجات من أشهر الماركات العالمية.
              </p>
            </motion.div>
          </div>

          {/* Values Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mb-16"
          >
            <h2 className="text-3xl font-bold text-center mb-8">قيمنا</h2>
            <div className="grid md:grid-cols-3 gap-6">
              <Card className="text-center p-6">
                <CardContent className="pt-6">
                  <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#C9A962]/35 bg-[#C9A962]/10 text-[#C9A962]">
                    <Sparkles className="h-6 w-6" />
                  </span>
                  <h3 className="text-xl font-bold mb-2">الجودة</h3>
                  <p className="text-gray-600">نختار فقط المنتجات الأصلية وعالية الجودة</p>
                </CardContent>
              </Card>
              <Card className="text-center p-6">
                <CardContent className="pt-6">
                  <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#C9A962]/35 bg-[#C9A962]/10 text-[#C9A962]">
                    <ShieldCheck className="h-6 w-6" />
                  </span>
                  <h3 className="text-xl font-bold mb-2">الثقة</h3>
                  <p className="text-gray-600">نبني علاقات طويلة الأمد مع عملائنا</p>
                </CardContent>
              </Card>
              <Card className="text-center p-6">
                <CardContent className="pt-6">
                  <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#C9A962]/35 bg-[#C9A962]/10 text-[#C9A962]">
                    <Award className="h-6 w-6" />
                  </span>
                  <h3 className="text-xl font-bold mb-2">التميز</h3>
                  <p className="text-gray-600">نسعى دائماً لتقديم الأفضل</p>
                </CardContent>
              </Card>
            </div>
          </motion.div>

          {/* Stats Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="bg-gradient-to-r from-[var(--gold-dark)] via-[var(--gold)] to-[var(--gold-light)] rounded-2xl p-8 text-white text-center"
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
              <div>
                <p className="text-4xl font-bold">500+</p>
                <p className="text-white/80">عميلة سعيدة</p>
              </div>
              <div>
                <p className="text-4xl font-bold">200+</p>
                <p className="text-white/80">منتج متنوع</p>
              </div>
              <div>
                <p className="text-4xl font-bold">22</p>
                <p className="text-white/80">محافظة نصلها</p>
              </div>
              <div>
                <p className="text-4xl font-bold">24/7</p>
                <p className="text-white/80">دعم متواصل</p>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Footer */}
      <MeadowFooter />
    </div>
  );
}
