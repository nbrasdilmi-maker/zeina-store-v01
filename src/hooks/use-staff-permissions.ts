"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchWithAuth } from "@/lib/api-client";

export interface StaffRole {
  id: string;
  name: string;
  nameAr: string;
  description: string | null;
  permissions: string[];
}

export interface StaffOverride {
  permissionKey: string;
  value: "allow" | "deny";
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  functionalRoleId: string | null;
  functionalRoleNameAr: string | null;
  overrides: StaffOverride[];
  effectivePermissions: string[];
}

interface StaffPayload {
  roles: StaffRole[];
  staff: StaffMember[];
  catalog: string[];
}

export function useStaffPermissions() {
  const [data, setData] = useState<StaffPayload>({
    roles: [],
    staff: [],
    catalog: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth("/api/admin/staff", { cache: "no-store" });
      if (!res.ok) throw new Error("تعذّر جلب بيانات الموظفين");
      const json = await res.json();
      setData({
        roles: Array.isArray(json.roles) ? json.roles : [],
        staff: Array.isArray(json.staff) ? json.staff : [],
        catalog: Array.isArray(json.catalog) ? json.catalog : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء الجلب");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { ...data, loading, error, reload: load };
}
