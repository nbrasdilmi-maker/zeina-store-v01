"use client";

import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuditLog, type AuditEntry } from "@/hooks/use-audit-log";
import styles from "./audit-log-tab.module.css";

const ACTION_OPTIONS = [
  { value: "", label: "كل العمليات" },
  { value: "USER_CREATED", label: "إنشاء مستخدم" },
  { value: "USER_UPDATED", label: "تعديل مستخدم" },
  { value: "ROLE_CHANGED", label: "تغيير دور" },
  { value: "STATUS_CHANGED", label: "تغيير حالة" },
  { value: "PERMISSION_CHANGED", label: "تغيير صلاحية" },
  { value: "CAPTAIN_ASSIGNED", label: "إسناد كابتن" },
  { value: "CAPTAIN_CHANGED", label: "تغيير كابتن" },
  { value: "CAPTAIN_CANCELLED", label: "إلغاء إسناد" },
  { value: "CAPTAIN_REASSIGNED", label: "إعادة إسناد" },
  { value: "DELIVERY_COMPLETED", label: "اكتمال تسليم" },
  { value: "PAYMENT_CONFIRMED", label: "تأكيد دفع" },
  { value: "PAYMENT_REJECTED", label: "رفض دفع" },
];

function metadataText(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "—";
  try {
    const text = JSON.stringify(metadata);
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  } catch {
    return "—";
  }
}

function resultClass(result: string): string {
  return result === "FAILURE" ? styles.resultFail : styles.resultOk;
}

function EntryRow({ entry }: { entry: AuditEntry }) {
  return (
    <>
      <td className={styles.td}>
        <span className={styles.action}>{entry.action}</span>
      </td>
      <td className={styles.td}>{entry.actorName || entry.actorId}</td>
      <td className={styles.td}>
        {entry.targetType}
        {entry.targetId ? ` · ${entry.targetId.slice(-8)}` : ""}
      </td>
      <td className={`${styles.td} ${resultClass(entry.result)}`}>{entry.result}</td>
      <td className={`${styles.td} ${styles.metadata}`}>{metadataText(entry.metadata)}</td>
      <td className={`${styles.td} ${styles.mono}`}>
        {new Date(entry.createdAt).toLocaleString("ar-YE")}
      </td>
    </>
  );
}

export function AuditLogTab() {
  const {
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
  } = useAuditLog();

  return (
    <section className={styles.panel}>
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>سجل التدقيق</h2>
          <p className={styles.hint}>{total} عملية مسجّلة — للقراءة فقط.</p>
        </div>
        <span className={styles.readOnly}>
          <ShieldCheck className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
          محمي من التعديل والحذف
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.filters}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="audit-search">بحث</label>
            <Input
              id="audit-search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="اسم المنفّذ، الهدف، المعرّف…"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="audit-action">العملية</label>
            <Select
              value={action || "all"}
              onValueChange={(value) => {
                setAction(value === "all" ? "" : value);
                setPage(1);
              }}
            >
              <SelectTrigger id="audit-action" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ACTION_OPTIONS.map((option) => (
                  <SelectItem key={option.value || "all"} value={option.value || "all"}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {error && <div className={styles.empty}>{error}</div>}

        {loading && entries.length === 0 ? (
          <div className={styles.cards}>
            {[0, 1, 2].map((item) => (
              <div key={item} className={styles.skeleton} aria-hidden="true" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className={styles.empty}>لا توجد عمليات مطابقة حالياً.</div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.th}>العملية</th>
                    <th className={styles.th}>المنفّذ</th>
                    <th className={styles.th}>الهدف</th>
                    <th className={styles.th}>النتيجة</th>
                    <th className={styles.th}>التفاصيل</th>
                    <th className={styles.th}>الوقت</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <EntryRow entry={entry} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.cards}>
              {entries.map((entry) => (
                <article key={entry.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <span className={styles.action}>{entry.action}</span>
                    <span className={resultClass(entry.result)}>{entry.result}</span>
                  </div>
                  <p className={styles.cardRow}>المنفّذ: {entry.actorName || entry.actorId}</p>
                  <p className={styles.cardRow}>
                    الهدف: {entry.targetType}
                    {entry.targetId ? ` · ${entry.targetId.slice(-8)}` : ""}
                  </p>
                  <p className={styles.cardRow}>{metadataText(entry.metadata)}</p>
                  <p className={`${styles.cardRow} ${styles.mono}`}>
                    {new Date(entry.createdAt).toLocaleString("ar-YE")}
                  </p>
                </article>
              ))}
            </div>
          </>
        )}

        <footer className={styles.footer}>
          <span className={styles.hint}>صفحة {page} من {totalPages}</span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className={styles.navBtn}
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              السابق
            </Button>
            <Button
              variant="outline"
              className={styles.navBtn}
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              التالي
            </Button>
          </div>
        </footer>
      </div>
    </section>
  );
}
