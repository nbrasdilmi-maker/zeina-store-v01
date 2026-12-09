#!/usr/bin/env node
/**
 * زينة ستور — اختبار حمل بسيط (قراءة فقط).
 * يرسل طلبات GET فقط على صفحات عامة ويقيس زمن الاستجابة والأخطاء.
 * لا يسجّل دخول ولا يعدّل أي بيانات.
 *
 * الاستخدام:
 *   node scripts/load-test.mjs [العنوان] [المدة بالثواني] [التزامن]
 * مثال:
 *   node scripts/load-test.mjs http://localhost:8080 30 20
 */
const base = (process.argv[2] || "http://localhost:8080").replace(/\/+$/, "");
const seconds = Math.max(1, Number(process.argv[3]) || 15);
const concurrency = Math.max(1, Number(process.argv[4]) || 5);
const paths = ["/", "/products", "/api/health"];

const deadline = Date.now() + seconds * 1000;
const latencies = [];
let ok = 0;
let failed = 0;
const errors = new Map();

function recordError(message) {
  const key = String(message).slice(0, 80);
  errors.set(key, (errors.get(key) || 0) + 1);
}

async function worker() {
  let i = 0;
  while (Date.now() < deadline) {
    const path = paths[i++ % paths.length];
    const started = performance.now();
    try {
      const res = await fetch(base + path, {
        signal: AbortSignal.timeout(15000),
        headers: { "user-agent": "zeina-load-test" },
      });
      await res.arrayBuffer(); // استهلاك الاستجابة كاملة
      latencies.push(performance.now() - started);
      if (res.ok) ok++;
      else {
        failed++;
        recordError("HTTP " + res.status + " " + path);
      }
    } catch (e) {
      failed++;
      latencies.push(performance.now() - started);
      recordError(e?.name || e?.message || "network error");
    }
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

console.log(`الهدف: ${base} | المدة: ${seconds}s | التزامن: ${concurrency}`);
const t0 = Date.now();
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsed = (Date.now() - t0) / 1000;

const sorted = [...latencies].sort((a, b) => a - b);
const total = ok + failed;
const rps = total / elapsed;
const avg = latencies.reduce((s, v) => s + v, 0) / (latencies.length || 1);

console.log("");
console.log("──────── النتيجة ────────");
console.log(`إجمالي الطلبات : ${total}  (${rps.toFixed(1)} طلب/ثانية)`);
console.log(`نجحت          : ${ok}`);
console.log(`فشلت          : ${failed}`);
console.log(`متوسط الزمن   : ${avg.toFixed(0)} ms`);
console.log(`p50 / p95 / p99: ${percentile(sorted, 50).toFixed(0)} / ${percentile(sorted, 95).toFixed(0)} / ${percentile(sorted, 99).toFixed(0)} ms`);
if (errors.size) {
  console.log("الأخطاء:");
  for (const [msg, count] of [...errors.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${count}× ${msg}`);
  }
}
console.log("تذكير: لا ترفع PM2_INSTANCES بناءً على هذا الرقم وحده — راقب أيضاً CPU/الذاكرة (docker stats) وأي خدمة تختنق أولاً.");
