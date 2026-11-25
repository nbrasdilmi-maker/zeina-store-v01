import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "تحميل المشروع",
  description: "صفحة تحميل نسخة المشروع.",
  path: "/download",
  noIndex: true,
});

export default function DownloadLayout({ children }: { children: ReactNode }) {
  return children;
}
