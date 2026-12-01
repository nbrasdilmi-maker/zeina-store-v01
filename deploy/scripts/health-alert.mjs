/**
 * زينة ستور — جرس إنذار البريد عند تعطل المتجر
 * ---------------------------------------------------------------------------
 * يعمل خارج Next.js (عبر cron على السيرفر أو محلياً عبر npm run health:alert).
 * القواعد الأمنية:
 * - لا يطبع أي قيمة من متغيرات البيئة (لا كلمات سر، لا عناوين DB).
 * - لا يرسل تفاصيل داخلية في البريد — فقط إشارة عامة + رمز الحالة/timeout.
 * - إيميل واحد فقط لكل عطل حقيقي (فترة هدوء قابلة للضبط).
 * - لا يكتب في قاعدة البيانات إطلاقاً — الملف الوحيد المكتوب هو ملف الحالة.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

const ALLOWED_ENV_KEYS = [
  "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD",
  "SMTP_FROM", "SMTP_FROM_NAME", "ADMIN_EMAIL", "MONITOR_ALERT_EMAIL",
  "HEALTH_CHECK_URL", "HEALTH_ALERT_COOLDOWN_MS", "DATABASE_URL",
];

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;
    const index = text.indexOf("=");
    if (index < 1) continue;
    const key = text.slice(0, index).trim();
    if (!ALLOWED_ENV_KEYS.includes(key)) continue;
    out[key] = text.slice(index + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

// في الحاوية المتغيرات موجودة أصلاً ⇒ لا شيء يُقرأ من الملفات.
// محلياً نقرأ deploy/.env ثم .env.local (الأخير يتقدّم) دون طباعة القيم.
if (!process.env.SMTP_HOST) {
  const merged = {
    ...readEnvFile(path.resolve(process.cwd(), "deploy/.env")),
    ...readEnvFile(path.resolve(process.cwd(), ".env.local")),
  };
  for (const [key, value] of Object.entries(merged)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const HEALTH_URL = process.env.HEALTH_CHECK_URL || "http://127.0.0.1:3000/api/health";
const COOLDOWN_MS = Number(process.env.HEALTH_ALERT_COOLDOWN_MS || 30 * 60 * 1000);
const STATE_DIR =
  process.env.HEALTH_ALERT_STATE_DIR ||
  (process.env.NODE_ENV === "production" ? "/app/logs" : path.resolve("deploy/data/logs"));
const STATE_FILE = path.join(STATE_DIR, "health-alert.state.json");

async function probeHealth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(HEALTH_URL, {
      signal: controller.signal,
      headers: { "Cache-Control": "no-store" },
    });
    const body = await response.json().catch(() => ({}));
    return {
      ok: response.ok && body?.status === "ok",
      reason: `HTTP ${response.status}`,
    };
  } catch {
    return {
      ok: false,
      reason: controller.signal.aborted ? "timeout" : "connection-failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

function lastAlertAt() {
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, "utf8"));
    return Number(parsed?.lastAlertAt) || 0;
  } catch {
    return 0;
  }
}

async function getRecipients() {
  const fromEnv = [process.env.MONITOR_ALERT_EMAIL, process.env.ADMIN_EMAIL]
    .flatMap((value) => String(value || "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
  if (fromEnv.length > 0) return fromEnv;

  //بديل أخير: بريد المدراء من قاعدة البيانات (إن كانت متاحة)
  let client = null;
  try {
    const { PrismaClient } = await import("@prisma/client");
    client = new PrismaClient();
    const admins = await client.user.findMany({
      where: { role: "ADMIN" },
      select: { email: true },
    });
    return admins.map((admin) => admin.email).filter(Boolean);
  } catch {
    return [];
  } finally {
    if (client) await client.$disconnect().catch(() => {});
  }
}

function senderIdentity() {
  const raw = process.env.SMTP_FROM || "no-reply@zeina-store.com";
  const email = raw.includes("<") ? raw.match(/<([^>]+)>/)?.[1] || "no-reply@zeina-store.com" : raw;
  const name =
    process.env.SMTP_FROM_NAME ||
    (raw.includes("<") ? raw.split("<")[0].trim() : "زينة ستور");
  return { email, name: name || "زينة ستور" };
}

async function sendAlert(reason) {
  const recipients = await getRecipients();
  if (recipients.length === 0) {
    console.warn("[health-alert] لا يوجد مستلمون — لم يُرسل شيء");
    return false;
  }

  const { email: fromEmail, name: fromName } = senderIdentity();
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "localhost",
    port: Number(process.env.SMTP_PORT || 25),
    secure: process.env.SMTP_SECURE === "true",
    ...(process.env.SMTP_USER && process.env.SMTP_PASSWORD
      ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }
      : {}),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  const text = `تنبيه آلي: فحص صحة متجر زينة لم ينجح (${reason}). يرجى مراجعة لوحة الأدمن.`;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;color:#3D3021;line-height:1.8">
    <h2 style="color:#8B2E2E">تنبيه: المتجر غير مستجيب</h2>
    <p>فحص الصحة البسيط لم يرجع نتيجة صحيحة (${reason}).</p>
    <p>هذا تنبيه آلي واحد فقط — لن تتكرر الرسالة قبل انقضاء فترة الهدوء.</p>
    <p>يرجى مراجعة لوحة الأدمن أو سجلات الحاوية لمعرفة السبب.</p>
  </div>`;

  try {
    await transport.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: recipients,
      subject: "زينة ستور — تنبيه تعطل المتجر",
      html,
      text,
    });
    console.log(`[health-alert] تم إرسال تنبيه إلى ${recipients.length} مستلم`);
    return true;
  } catch {
    console.error("[health-alert] تعذّر إرسال البريد — سيُعاد المحاولة في الدورة القادمة");
    return false;
  } finally {
    transport.close();
  }
}

const result = await probeHealth();
if (result.ok) {
  console.log("[health-alert] المتجر شغال — لا شيء لإرساله");
} else {
  const now = Date.now();
  if (now - lastAlertAt() < COOLDOWN_MS) {
    console.log("[health-alert] العطل مستمر — التنبيه مؤجل بسبب فترة الهدوء");
  } else {
    const sent = await sendAlert(result.reason);
    if (sent) {
      mkdirSync(STATE_DIR, { recursive: true });
      writeFileSync(STATE_FILE, JSON.stringify({ lastAlertAt: now }));
    }
    process.exitCode = sent ? 0 : 1;
  }
}
