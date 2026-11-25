"use client";

/**
 * زينة ستور — لوحة ألوان الرسوم البيانية المتجاوبة مع السمة
 * ----------------------------------------------------------------------------
 * الرسوم (recharts) تحتاج قيم ألوان فعلية (لا رموز CSS في كل الحالات)،
 * لذلك نقرأ السمة من `next-themes` ونختار اللوحة المناسبة.
 */
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export interface AdminChartPalette {
  accent: string;
  accentStrong: string;
  primary: string;
  border: string;
  textSubtle: string;
  surface: string;
  isDark: boolean;
}

const LIGHT: AdminChartPalette = {
  accent: "#c9a962",
  accentStrong: "#b8956e",
  primary: "#3d3021",
  border: "#e7dfd2",
  textSubtle: "#9a8f80",
  surface: "#ffffff",
  isDark: false,
};

const DARK: AdminChartPalette = {
  accent: "#d4b36a",
  accentStrong: "#c2a273",
  primary: "#f2e7d3",
  border: "#322b23",
  textSubtle: "#8a7f71",
  surface: "#1c1815",
  isDark: true,
};

/** ألوان حالات الطلبات — نسخة نهارية وليلية */
const STATUS_LIGHT: Record<string, string> = {
  PENDING: "#d9a441",
  PROCESSING: "#c9a962",
  SHIPPED: "#8f7bd8",
  DELIVERED: "#2f9e6a",
  COMPLETED: "#1f7a4d",
  CANCELLED: "#d0574a",
};

const STATUS_DARK: Record<string, string> = {
  PENDING: "#e8b063",
  PROCESSING: "#d4b36a",
  SHIPPED: "#a894ea",
  DELIVERED: "#57c894",
  COMPLETED: "#4cc38a",
  CANCELLED: "#ef6a5e",
};

/** خطّاف لوحة الألوان — يتبع السمة الحالية */
export function useAdminChartTheme(): AdminChartPalette {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return mounted && resolvedTheme === "dark" ? DARK : LIGHT;
}

/** خطّاف ألوان حالات الطلبات — يتبع السمة الحالية */
export function useOrderStatusColors(): Record<string, string> {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return mounted && resolvedTheme === "dark" ? STATUS_DARK : STATUS_LIGHT;
}
