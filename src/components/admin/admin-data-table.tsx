"use client";

import type { ReactNode } from "react";
import styles from "./admin-theme.module.css";

export interface AdminDataTableColumn<T> {
  key: string;
  header: string;
  /** محتوى الخلية */
  cell: (row: T) => ReactNode;
  /** محاذاة (start = يمين افتراضياً في RTL) */
  align?: "start" | "center" | "end";
}

export interface AdminDataTableProps<T> {
  columns: AdminDataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** عرض بطاقة بدل الجدول على الجوال */
  renderCard: (row: T) => ReactNode;
  emptyState?: ReactNode;
  caption?: string;
}

/**
 * جدول موحّد:
 *  - الشاشات المتوسطة فأكبر: جدول داخل حاوية تمرير أفقي
 *  - الجوال: بطاقات (لا كسر للتخطيط)
 */
export function AdminDataTable<T>({
  columns,
  rows,
  rowKey,
  renderCard,
  emptyState,
  caption,
}: AdminDataTableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <>
      <div className={`${styles["zadmin-table-wrap"]} hidden md:block`}>
        <table className={styles["zadmin-table"]}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  style={
                    column.align === "center"
                      ? { textAlign: "center" }
                      : column.align === "end"
                        ? { textAlign: "left" }
                        : undefined
                  }
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    style={
                      column.align === "center"
                        ? { textAlign: "center" }
                        : column.align === "end"
                          ? { textAlign: "left" }
                          : undefined
                    }
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => (
          <div key={rowKey(row)}>{renderCard(row)}</div>
        ))}
      </div>
    </>
  );
}
