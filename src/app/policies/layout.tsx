import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "السياسات والشروط",
  description:
    "تعرّفي على سياسات الشحن والاستبدال والإرجاع والخصوصية وشروط الاستخدام في متجر زينة.",
  path: "/policies",
  keywords: ["سياسات زينة", "الشحن والاستبدال", "الخصوصية", "شروط الاستخدام"],
});

export default function PoliciesLayout({ children }: { children: ReactNode }) {
  return children;
}
