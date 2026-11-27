"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/api-client";

export interface AuditEntry {
  id: string;
  actorId: string;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  result: string;
  metadata: unknown;
  createdAt: string;
}

export function useAuditLog() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (query.trim()) params.set("q", query.trim());
      if (action) params.set("action", action);
      const res = await fetchWithAuth(`/api/admin/audit?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("تعذّر جلب سجل التدقيق");
      const data = await res.json();
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setTotal(Number(data.total) || 0);
      setTotalPages(Number(data.totalPages) || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء الجلب");
    } finally {
      setLoading(false);
    }
  }, [page, query, action]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 300);
    return () => window.clearTimeout(timer);
  }, [load]);

  return {
    entries,
    total,
    totalPages,
    page,
    setPage,
    query,
    setQuery,
    action,
    setAction,
    loading,
    error,
    reload: load,
  };
}
