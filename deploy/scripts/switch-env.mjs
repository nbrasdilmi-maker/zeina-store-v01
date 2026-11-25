/**
 * زينة ستور — ضبط متغيرات البيئة حسب وضع التشغيل
 * الاستخدام: node deploy/scripts/switch-env.mjs dev|docker
 */
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "dev" ? "dev" : "docker";
const root = process.cwd();
const envPath = path.join(root, ".env.local");

if (!fs.existsSync(envPath)) {
  console.log("[switch-env] لا يوجد .env.local — لا حاجة لتعديل.");
  process.exit(0);
}

const raw = fs.readFileSync(envPath, "utf8");
const crlf = raw.includes("\r\n");
const lines = raw.replace(/\r\n/g, "\n").split("\n");

const DB_HOST_PORT = process.env.DB_HOST_PORT || "5433";
const DB_USER = process.env.POSTGRES_USER || "zeina";
const DB_PASSWORD = process.env.POSTGRES_PASSWORD || "zeina_dev_password";
const DB_NAME = process.env.POSTGRES_DB || "zeina";

const settings =
  mode === "dev"
    ? {
        // تطوير: كل الخدمات عبر منافذ المضيف
        DATABASE_URL: `postgresql://${DB_USER}:${DB_PASSWORD}@localhost:${DB_HOST_PORT}/${DB_NAME}?schema=public`,
        DIRECT_URL: `postgresql://${DB_USER}:${DB_PASSWORD}@localhost:${DB_HOST_PORT}/${DB_NAME}?schema=public`,
        REDIS_URL: "redis://localhost:6380",
        NEXT_PUBLIC_REALTIME_URL: "http://localhost:3001",
        REALTIME_INTERNAL_URL: "http://localhost:3001",
        SMTP_HOST: "mailpit",
        SMTP_PORT: "1025",
        SMTP_SECURE: "false",
        MEDIA_ROOT: path.join(root, "public", "uploads").replace(/\\/g, "/"),
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
        APP_URL: "http://localhost:3000",
        ALLOWED_ORIGINS: "http://localhost:3000,http://localhost:3001",
        NODE_ENV: "development",
      }
    : {
        // إنتاج محلي (Docker): الخدمات بأسماء الحاويات
        DATABASE_URL: `postgresql://${DB_USER}:${DB_PASSWORD}@db:5432/${DB_NAME}?schema=public`,
        DIRECT_URL: `postgresql://${DB_USER}:${DB_PASSWORD}@db:5432/${DB_NAME}?schema=public`,
        REDIS_URL: "redis://redis:6379",
        NEXT_PUBLIC_REALTIME_URL: "http://localhost:3001",
        REALTIME_INTERNAL_URL: "http://realtime:3001",
        SMTP_HOST: "mailpit",
        SMTP_PORT: "1025",
        SMTP_SECURE: "false",
        MEDIA_ROOT: "/app/public/uploads",
        NEXT_PUBLIC_SITE_URL: "http://localhost:8080",
        APP_URL: "http://localhost:8080",
        ALLOWED_ORIGINS: "http://localhost:8080",
        NODE_ENV: "production",
      };

const managed = new Set(Object.keys(settings));
const kept = [];
const applied = {};

for (const line of lines) {
  const match = line.match(/^\s*([A-Z0-9_]+)=/);
  if (match && managed.has(match[1])) {
    // we'll re-emit these below in a stable order
    continue;
  }
  kept.push(line);
}

// إزالة الأسطر الفارغة الزائدة في النهاية
while (kept.length && kept[kept.length - 1].trim() === "") kept.pop();

const block = [
  "",
  "# ===== إعدادات وضع التشغيل (تُدار آلياً بواسطة switch-dev.ps1 / switch-docker.ps1) =====",
  ...Object.entries(settings).map(([key, value]) => `${key}=${value}`),
  "",
];

const output = [...kept, ...block].join("\n");
fs.writeFileSync(envPath, crlf ? output.replace(/\n/g, "\r\n") : output, "utf8");

for (const [key, value] of Object.entries(settings)) applied[key] = value;

console.log(`[switch-env] تم ضبط وضع «${mode}» في .env.local`);
for (const [key, value] of Object.entries(applied)) {
  console.log(`   ${key} = ${value}`);
}
