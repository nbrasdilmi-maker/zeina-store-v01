import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "اتصلي بنا",
  description:
    "تواصلي مع فريق متجر زينة عبر واتساب أو الهاتف أو البريد الإلكتروني، وسنعود إليك في أقرب وقت.",
  path: "/contact",
  keywords: ["تواصل زينة", "خدمة العملاء", "واتساب زينة"],
});

export default function ContactLayout({ children }: { children: ReactNode }) {
  return children;
}
