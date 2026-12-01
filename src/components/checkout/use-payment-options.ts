"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface PaymentOptionAccount {
  id: string;
  title: string;
  type: "WALLET" | "BANK" | "TRANSFER";
  accountNumber: string;
  accountName: string | null;
  bankName: string | null;
  instructions: string | null;
  iconUrl: string | null;
  recipientName: string | null;
  phone: string | null;
  order: number;
}

export interface PaymentTransferInfo {
  name: string;
  phone: string;
}

/**
 * بيانات الدفع التي يديرها الأدمن.
 * تُجلب عند أول اختيار لطريقة دفع (داخل معالج حدث)، لا داخل effect،
 * حتى لا تتكرر الطلبات ولا يحدث تحديث حالة أثناء التصيير.
 */
export function usePaymentOptions() {
  const [accounts, setAccounts] = useState<PaymentOptionAccount[]>([]);
  const [transferInfo, setTransferInfo] = useState<PaymentTransferInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadedRef = useRef(false);

  const ensureLoaded = useCallback(async (force = false) => {
    if (!force && loadedRef.current) return;
    loadedRef.current = true;
    try {
      const response = await fetch("/api/payment-accounts", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("load failed");
      const data = await response.json().catch(() => ({}));
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      setTransferInfo(data.transferInfo ?? null);
      setError("");
      setLoading(false);
    } catch {
      setError("تعذّر تحميل بيانات الدفع. أعد المحاولة.");
      setLoading(false);
      loadedRef.current = false;
    }
  }, []);

  return { accounts, transferInfo, loading, error, ensureLoaded };
}
