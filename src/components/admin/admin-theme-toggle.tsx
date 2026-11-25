
"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import styles from "./admin-theme.module.css";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "تفعيل الوضع النهاري" : "تفعيل الوضع الليلي"}
      title={isDark ? "الوضع النهاري" : "الوضع الليلي"}
      className={`${styles["zadmin-btn"]} ${styles["zadmin-btn-ghost"]} ${styles["zadmin-icon-btn"]} ${className}`}
    >
      <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        {mounted && isDark ? (
          <Sun
            className="h-[18px] w-[18px] text-amber-400 transition-all duration-300 hover:rotate-45"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        ) : (
          <Moon
            className="h-[18px] w-[18px] text-indigo-500 transition-all duration-300 hover:-rotate-12"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        )}
      </span>
    </button>
  );
}
