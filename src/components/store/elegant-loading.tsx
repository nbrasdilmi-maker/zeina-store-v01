"use client";

import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";

/** شاشة التحميل الأناقة للمتجر — مكوّن مستقل بدون أي بيانات أو حالة */
export function ElegantLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#FAF7F2] to-[#F5EFE6]">
      <div className="text-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
          className="w-20 h-20 mx-auto mb-6"
        >
          <Sparkles className="w-full h-full text-[#C9A962]" />
        </motion.div>
        <h2 className="text-2xl font-bold text-[#8B7355] mb-2">زينة</h2>
        <p className="text-[#A69B8D]">جاري التحميل...</p>
      </div>
    </div>
  );
}
