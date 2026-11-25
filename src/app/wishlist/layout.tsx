import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "المفضلة",
  description: "احتفظي بمنتجاتك المفضلة من متجر زينة وارجعي إليها في أي وقت.",
  path: "/wishlist",
  noIndex: true,
});

export default function WishlistLayout({ children }: { children: ReactNode }) {
  return children;
}
