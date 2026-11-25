"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Truck, Shield } from "lucide-react";
import { useState, useEffect } from "react";

export function FeaturesStrip() {
  const [currentIndex, setCurrentIndex] = useState(0);

  const slides = [
    { title: "لماذا زينة؟", description: "تجربة تسوق فريدة ومميزة", icon: Sparkles },
    { title: "منتجات أصلية 100%", description: "ضمان الجودة والأصالة", icon: Sparkles },
    { title: "توصيل لجميع المحافظات", description: "توصيل سريع وآمن", icon: Truck },
    { title: "دفع آمن وموثوق", description: "خيارات دفع متعددة", icon: Shield },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const activeSlide = slides[currentIndex];

  return (
    // الحاوية الخارجية: خلفية الصفحة (شفافة) لتوسيط الشريط
    <div className="w-full bg-[#FAF7F2] py-8 flex justify-center">
      
      {/* الشريط العائم الفاخر */}
      <div className="relative w-[90%] max-w-3xl bg-[#1F1D1B] rounded-full shadow-lg border border-[#D9831E]/20 overflow-hidden">
        
        {/* محتوى الشريط */}
        <div className="relative h-16 flex items-center justify-center px-6">
          
          <AnimatePresence mode="wait">
            <motion.div
              key={currentIndex}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="flex items-center justify-center gap-3 w-full"
            >
              {/* الأيقونة الذهبية */}
              <div className="flex-shrink-0 text-[#D9831E]">
                <activeSlide.icon className="h-5 w-5 md:h-6 md:w-6" />
              </div>
              
              {/* النص: عنوان ووصف */}
              <div className="flex flex-col md:flex-row items-center md:gap-3 text-right md:text-center">
                <h3 className="text-sm md:text-base font-bold text-[#F3D8B6]">
                  {activeSlide.title}
                </h3>
                <span className="hidden md:inline text-[#F3D8B6]/30">|</span>
                <p className="text-[11px] md:text-sm text-[#F3D8B6]/70">
                  {activeSlide.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

        </div>

        {/* مؤشرات صغيرة جداً في الأسفل */}
        <div className="absolute bottom-0 inset-x-0 flex items-center justify-center gap-1 pb-1">
          {slides.map((_, index) => (
            <div
              key={index}
              className={`h-[2px] rounded-full transition-all duration-300 ${
                index === currentIndex 
                  ? "w-6 bg-[#D9831E]" 
                  : "w-1 bg-[#F3D8B6]/20"
              }`}
            />
          ))}
        </div>

      </div>
    </div>
  );
}