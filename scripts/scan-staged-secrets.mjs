/**
 * زينة ستور — فحص الحزمة المرحّلة قبل الـ commit: بحث عن أسرار مسرّبة
 */
import { execSync } from "node:child_process";

function run(cmd) {
  return execSync(cmd, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const diff = run("git diff --cached");
const added = diff
  .split("\n")
  .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
  .map((l) => l.slice(1));

const PATTERNS = [
  { name: "JWT_SECRET بقيمة", re: /JWT_SECRET\s*=\s*["']?[A-Za-z0-9+/=_-]{16,}/ },
  { name: "ENCRYPTION_KEY بقيمة", re: /ENCRYPTION_KEY\s*=\s*["']?[A-Za-z0-9+/=_-]{16,}/ },
  { name: "POSTGRES_PASSWORD بقيمة", re: /POSTGRES_PASSWORD\s*=\s*["']?[^\s"']{6,}/ },
  { name: "SMTP_PASSWORD بقيمة", re: /SMTP_PASSWORD\s*=\s*["']?[^\s"']{6,}/ },
  { name: "DATABASE_URL بكلمة مرور", re: /DATABASE_URL\s*=\s*postgres[^"']*:[^@"' ]+@/ },
  { name: "مفتاح API حي", re: /sk_live[A-Za-z0-9]{10,}|sk-[A-Za-z0-9]{24,}/ },
  { name: "GitHub token", re: /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "AWS key", re: /AKIA[A-Z0-9]{16}/ },
  { name: "Google API key", re: /AIza[0-9A-Za-z_-]{30,}/ },
  { name: "Slack/Discord webhook", re: /hooks\.(slack\.com|discord\.com)\/services\/[A-Za-z0-9+/]{20,}/ },
];

let hits = 0;
for (const { name, re } of PATTERNS) {
  const found = added.filter((l) => re.test(l));
  if (found.length) {
    hits += found.length;
    console.log(`[!] ${name}:`);
    found.slice(0, 4).forEach((l) => console.log(`    ${l.trim().slice(0, 140)}`));
  }
}

// كلمات مرور ثابتة داخل الكود
const hardcoded = added.filter((l) =>
  /password\s*[:=]\s*["'][^"']{5,}["']/i.test(l) &&
  !/process\.env|CHANGE_ME|placeholder|example|your-|xxx/i.test(l),
);
if (hardcoded.length) {
  hits += hardcoded.length;
  console.log("[!] كلمات مرور ثابتة محتملة:");
  hardcoded.slice(0, 6).forEach((l) => console.log(`    ${l.trim().slice(0, 140)}`));
}

console.log(
  hits === 0
    ? "\n[ok] الحزمة نظيفة — لا أسرار حقيقية."
    : `\n[!] يحتاج مراجعة يدوية: ${hits} موضع.`,
);
console.log(`[info] أسطر مضافة: ${added.length}`);
