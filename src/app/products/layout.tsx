import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "كل المنتجات",
  description:
    "تسوقي تشكيلة زينة من الأكسسوارات وأدوات التجميل والعطور الفاخرة بأسعار مناسبة وتوصيل سريع داخل اليمن.",
  path: "/products",
  keywords: ["منتجات زينة", "أكسسوارات", "عطور", "أدوات تجميل", "تسوق أونلاين اليمن"],
});

export default function ProductsLayout({ children }: { children: ReactNode }) {
  return children;
}
