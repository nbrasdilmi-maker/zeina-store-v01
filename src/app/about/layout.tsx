import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "من نحن",
  description:
    "تعرّفي على قصة متجر زينة ورؤيتنا في تقديم الأكسسوارات وأدوات التجميل والعطور الفاخرة في اليمن.",
  path: "/about",
  keywords: ["عن زينة", "قصة متجر زينة", "متجر تجميل اليمن"],
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
