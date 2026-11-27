"use client";

import { useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/api-client";
import { CHANNELS, subscribeToChannel } from "@/lib/realtime-client";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  role: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
  _count: { products: number; orders: number };
}

/** بحث/فلاتر/صفحات المستخدمين من الخادم، مع debounce. */
export function useUsersQuery(initialRole = "") {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setRole(initialRole);
    setPage(1);
  }, [initialRole]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (role) params.set("role", role);
      if (status) params.set("status", status);

      try {
        const res = await fetchWithAuth(`/api/users?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("تعذّر جلب المستخدمين");
        const data = await res.json();
        if (!cancelled) {
          setUsers(Array.isArray(data.users) ? data.users : []);
          setTotal(Number(data.total) || 0);
          setTotalPages(Number(data.totalPages) || 1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "حدث خطأ أثناء الجلب");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, role, status, page, refreshKey]);

  // تحديث فوري لقائمة المستخدمين عند أي تغيير من إدارة أخرى.
  useEffect(() => {
    return subscribeToChannel(CHANNELS.ADMIN, "user:updated", () => {
      setRefreshKey((key) => key + 1);
    });
  }, []);

  return {
    users,
    total,
    totalPages,
    page,
    setPage,
    query,
    setQuery,
    role,
    setRole,
    status,
    setStatus,
    loading,
    error,
    refresh: () => setRefreshKey((k) => k + 1),
  };
}
