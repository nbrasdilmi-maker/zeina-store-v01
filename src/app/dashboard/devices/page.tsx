"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchDeviceSessions,
  revokeDeviceSession,
  renameDeviceSession,
  type DeviceSession,
} from "@/lib/client-session";

/** SEC-029: صفحة إدارة الجلسات والأجهزة — تعتمد على الكوكي لا على توكن محلي. */
export default function DevicesPage() {
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const data = await fetchDeviceSessions();
    setSessions(data);
    setError(data.length ? "" : "لا توجد جلسات نشطة حالياً.");
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const revoke = async (id: string) => {
    if (!window.confirm("إنهاء هذه الجلسة على الجهاز المحدد؟")) return;
    const ok = await revokeDeviceSession(id);
    if (ok) await load();
    else setError("تعذّر إنهاء الجلسة");
  };

  const rename = async (item: DeviceSession) => {
    const label = window.prompt("اسم جديد للجهاز:", item.deviceLabel || "");
    if (!label) return;
    const ok = await renameDeviceSession(item.id, label);
    if (ok) await load();
  };

  return (
    <main className="mx-auto max-w-4xl p-6" dir="rtl">
      <h1 className="mb-2 text-2xl font-bold">الأجهزة والجلسات النشطة</h1>
      <p className="mb-6 text-sm opacity-70">
        يمكنك مراجعة الأجهزة المسجّلة الدخول إلى حسابك وإنهاء أي جلسة غير مألوفة.
      </p>

      {error && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-800">{error}</p>}
      {loading && <p>جارٍ التحميل...</p>}

      <ul className="space-y-3">
        {sessions.map((s) => (
          <li key={s.id} className="rounded-xl border p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <button
                  onClick={() => void rename(s)}
                  className="font-semibold underline decoration-dotted"
                  title="إعادة تسمية الجهاز"
                >
                  {s.deviceLabel || "جهاز بلا اسم"}
                </button>
                <p className="text-xs opacity-60" dir="ltr">{s.ipAddress || "—"}</p>
                <p className="text-xs opacity-60">
                  آخر نشاط: {new Date(s.lastUsedAt).toLocaleString("ar")} ·{" "}
                  {s.active ? "نشطة" : "منتهية"}
                </p>
              </div>
              {s.active && (
                <button
                  onClick={() => void revoke(s.id)}
                  className="rounded-lg bg-red-600 px-3 py-2 text-white hover:bg-red-700"
                >
                  إنهاء الجلسة
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
