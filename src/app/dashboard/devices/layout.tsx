import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "أجهزتي",
  description: "إدارة الأجهزة والجلسات النشطة لحسابك في متجر زينة.",
  path: "/dashboard/devices",
  noIndex: true,
});

export default function DevicesLayout({ children }: { children: ReactNode }) {
  return children;
}
