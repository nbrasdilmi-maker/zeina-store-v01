"use client";

import { Card, CardContent } from "@/components/ui/card";

/** هيكل تحميل المنتجات */
export function ProductsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card
          key={i}
          className="overflow-hidden border-0 rounded-2xl shadow-lg"
        >
          <div className="aspect-square animate-pulse bg-gradient-to-br from-gray-100 to-gray-200" />
          <CardContent className="space-y-3 p-4">
            <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200" />
            <div className="h-4 animate-pulse rounded bg-gray-200" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
