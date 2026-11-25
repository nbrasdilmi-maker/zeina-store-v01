import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "الأقسام",
  description:
    "تصفحي أقسام متجر زينة: العطور والأكسسوارات وأدوات التجميل والعناية الشخصية، واختاري ما يناسب ذوقك.",
  path: "/categories",
  keywords: ["أقسام متجر زينة", "عطور", "أكسسوارات", "تجميل"],
});

export default function CategoriesLayout({ children }: { children: ReactNode }) {
  return children;
}
