"use client";

import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/** زر «عرض جميع المنتجات» — ثابت بلا بيانات */
export function ProductsViewAll() {
  return (
    <div className="text-center mt-16">
      <Link href="/products">
        <Button
          size="lg"
          variant="outline"
          className="border-2 border-[#C9A962] text-[#8B7355] hover:bg-[#C9A962] hover:text-white px-12 py-7 text-lg rounded-full transition-all duration-300 group"
        >
          عرض جميع المنتجات
          <ArrowLeft className="mr-2 h-5 w-5 group-hover:-translate-x-1 transition-transform" />
        </Button>
      </Link>
    </div>
  );
}
