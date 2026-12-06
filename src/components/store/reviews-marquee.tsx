"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Star, ShieldCheck } from "lucide-react";

// واجهة بيانات التقييم
interface Review {
  id: string;
  rating: number;
  comment: string | null;
  user: { name: string } | null;
  product?: { nameAr: string } | null;
}



export function ReviewsMarquee() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const fetchReviews = async () => {
      try {
        const res = await fetch("/api/reviews/all", { cache: "no-store" });
        const data = res.ok
          ? await res.json().catch(() => ({ reviews: [] }))
          : { reviews: [] };
        const fetched = Array.isArray(data.reviews) ? data.reviews : [];
        if (cancelled) return;
        setReviews(fetched);
        // لا تقييمات بعد ⇒ ننتظر ثم نحاول مجدداً حتى يظهر أول تقييم.
        // التقييمات تتغير نادراً — لا داعي لاستهلاك حصة الـRate كل 15 ثانية.
        timer = setTimeout(() => void fetchReviews(), fetched.length ? 300_000 : 60_000);
      } catch {
        if (!cancelled) {
          timer = setTimeout(() => void fetchReviews(), 60_000);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchReviews();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (reviews.length <= 1) return;
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % reviews.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [reviews.length]);

  if (loading || reviews.length === 0) return null;

  const activeReview = reviews[activeIndex];
  const score = activeReview.rating || 5;

  return (
    // تم إزالة الخلفية السوداء من هذه الحاوية
    <div className="relative w-full h-[400px] flex items-center justify-center overflow-hidden rounded-2xl bg-transparent">
      
      {/* توهج الخلفية (Aura) - جعلناه ذهبياً شفافاً ليناسب الخلفية الفاتحة */}
      <div className="absolute inset-0 pointer-events-none">
        <motion.div 
          animate={{ x: ["0%", "10%", "0%"], y: ["0%", "5%", "0%"] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-1/4 left-1/4 w-64 h-64 bg-[#C9A962]/10 rounded-full blur-[80px]"
        />
        <motion.div 
          animate={{ x: ["0%", "-10%", "0%"], y: ["0%", "-5%", "0%"] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-[#C9A962]/10 rounded-full blur-[80px]"
        />
      </div>

      {/* البطاقات المتراصة */}
      <div className="relative w-[300px] md:w-[360px] h-[280px] perspective-[1000px]">
        <AnimatePresence mode="popLayout">
          {reviews.map((review, index) => {
            const offset = (index - activeIndex + reviews.length) % reviews.length;
            const isFront = offset === 0;
            const isSecond = offset === 1;
            const isThird = offset === 2;

            if (offset > 2) return null;

            return (
              <motion.div
                key={review.id}
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                animate={{
                  opacity: isFront ? 1 : isSecond ? 0.6 : isThird ? 0.3 : 0,
                  y: isFront ? 0 : isSecond ? -20 : isThird ? -40 : -60,
                  scale: isFront ? 1 : isSecond ? 0.95 : isThird ? 0.9 : 0.85,
                  zIndex: reviews.length - offset,
                  rotateX: isFront ? 0 : 5,
                }}
                exit={{ opacity: 0, scale: 0.8, y: -50 }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                // جعلنا البطاقة نفسها سوداء داكنة لتبدو واضحة على الخلفية الفاتحة
                className={`absolute inset-0 p-6 rounded-3xl border border-white/10 backdrop-blur-md bg-gradient-to-br from-[#2A2A2A]/95 to-[#1C1C1C]/95 shadow-2xl flex flex-col justify-between`}
                style={{
                  boxShadow: isFront ? "0 20px 40px -10px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1)" : "none"
                }}
              >
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex gap-1">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${i < Math.floor(score) ? "fill-[#C9A962] text-[#C9A962]" : "text-white/20"}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-bold text-white/80">{score.toFixed(1)}</span>
                  <div className="mr-auto flex items-center gap-1 text-[10px] text-[#C9A962] bg-[#C9A962]/10 px-2 py-1 rounded-full">
                    <ShieldCheck className="w-3 h-3" />
                    <span>موثق</span>
                  </div>
                </div>

                <p className="text-sm md:text-base text-[#F3D8B6]/90 leading-relaxed text-right flex-1 overflow-hidden">
                  "{review.comment || "تجربة تسوق ممتازة"}"
                </p>

                <div className="flex items-center gap-3 mt-4 pt-4 border-t border-white/10">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#C9A962] to-[#8B7355] flex items-center justify-center text-[#1C1C1C] font-bold text-sm shadow-inner">
                    {review.user?.name?.charAt(0) || "ع"}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{review.user?.name || "عميل زينة"}</h4>
                    <p className="text-[10px] text-white/50">عميل موثق</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* أزرار التحكم (النقاط) */}
      <div className="absolute bottom-6 left-0 right-0 flex justify-center gap-2 z-50">
        {reviews.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setActiveIndex(idx)}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              idx === activeIndex ? "w-8 bg-[#C9A962]" : "w-2 bg-black/20 hover:bg-black/40"
            }`}
            aria-label={`المراجعة ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
}