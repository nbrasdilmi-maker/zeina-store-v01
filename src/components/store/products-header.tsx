"use client";

import { motion } from "framer-motion";

/** عنوان قسم المنتجات — ثابت بلا بيانات */
export function ProductsHeader() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="text-center mb-12 md:mb-16"
    >
      <span className="text-[#C9A962] text-sm tracking-[0.3em] uppercase mb-4 block">
        تشكيلتنا
      </span>
      <h2 className="text-4xl md:text-5xl font-bold text-[#3D3021] mb-4">
        المنتجات حسب الأقسام
      </h2>
      <p className="text-[#8B7355] max-w-xl mx-auto text-lg">
        كل قسم في مكان واحد — منتجات العطور في قسمها، ومنتجات التجميل
        في قسمها، وكل فئة مرتبة بعناية
      </p>
    </motion.div>
  );
}
