"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/api-client";

interface Person {
  id: string;
  name: string;
  email?: string;
  phone?: string;
}

export function useOrderAssignment(open: boolean) {
  const [agents, setAgents] = useState<Person[]>([]);
  const [captains, setCaptains] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([
        fetchWithAuth("/api/orders/assign-agent", { cache: "no-store" }),
        fetchWithAuth("/api/admin/captains", { cache: "no-store" }),
      ]);
      if (a.ok) {
        const data = await a.json();
        setAgents(Array.isArray(data.agents) ? data.agents : []);
      }
      if (c.ok) {
        const data = await c.json();
        setCaptains(Array.isArray(data.captains) ? data.captains : []);
      }
    } catch {
      setAgents([]);
      setCaptains([]);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const assignAgent = useCallback(
    async (orderId: string, agentId: string) => {
      setBusy(true);
      try {
        const res = await fetchWithAuth("/api/orders/assign-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId, agentId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "تعذّر الإسناد");
        return true;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const assignCaptain = useCallback(
    async (
      orderId: string,
      captainId: string,
      deliveryFeePaid: boolean,
      deliveryFeeToCollect: number,
    ) => {
      setBusy(true);
      try {
        const res = await fetchWithAuth("/api/orders/assign-captain", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            action: "assign",
            captainId,
            deliveryFeePaid,
            deliveryFeeToCollect,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "تعذّر الإرسال للكابتن");
        return true;
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return { agents, captains, busy, assignAgent, assignCaptain, reload: load };
}
