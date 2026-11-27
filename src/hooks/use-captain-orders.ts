"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/api-client";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

export interface CaptainOrder {
  id: string;
  status: string;
  deliveryStatus: string;
  createdAt: string;
  address: string;
  governorate: string | null;
  phone: string;
  locationUrl: string | null;
  deliveryNote: string | null;
  deliveryFeePaid: boolean;
  deliveryFeeToCollect: number;
  deliveredAt: string | null;
  customer: { name: string; phone: string } | null;
  items: Array<{
    quantity: number;
    product: { nameAr: string; mainImage: string; sku: string | null };
  }>;
}

export function useCaptainOrders(userId: string) {
  const [orders, setOrders] = useState<CaptainOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchWithAuth("/api/captain/orders", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("تعذّر جلب الطلبات");
      const data = await response.json();
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء الجلب");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return subscribeToChannel(CHANNELS.user(userId), "order:updated", () => {
      void load();
    });
  }, [load, userId]);

  const deliver = useCallback(
    async (orderId: string) => {
      const response = await fetchWithAuth("/api/captain/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذّر تأكيد التسليم");
      await load();
      return true;
    },
    [load],
  );

  return { orders, loading, error, reload: load, deliver };
}
