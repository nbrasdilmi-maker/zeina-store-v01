"use client";

import { useEffect } from "react";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

/** اشتراك دائم في أحداث الطلبات داخل لوحة الإدارة — بلا مفتاح تعطيل. */
export function useOrderEvents(onChange: () => void, userId?: string) {
  useEffect(() => {
    const listeners = [
      subscribeToChannel(CHANNELS.ADMIN, "order:updated", onChange),
      subscribeToChannel(CHANNELS.ADMIN, "captain:assigned", onChange),
      subscribeToChannel(CHANNELS.ADMIN, "captain:reassigned", onChange),
      subscribeToChannel(CHANNELS.ADMIN, "delivery:completed", onChange),
      subscribeToChannel(CHANNELS.ADMIN, "permission:changed", onChange),
      ...(userId
        ? [subscribeToChannel(CHANNELS.user(userId), "order:updated", onChange)]
        : []),
    ];
    return () => listeners.forEach((off) => off());
  }, [onChange, userId]);
}
