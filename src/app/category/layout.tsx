import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

/**
 * /category صفحة قديمة لعرض الأقسام، والصفحة الرسمية هي /categories.
 * نمنع فهرستها لتجنب تكرار المحتوى.
 */
export const metadata: Metadata = buildPageMetadata({
  title: "الأقسام",
  description: "تصفحي جميع أقسام متجر زينة.",
  path: "/category",
  noIndex: true,
});

export default function LegacyCategoryLayout({ children }: { children: ReactNode }) {
  return children;
}
