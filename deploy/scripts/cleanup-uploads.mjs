#!/usr/bin/env node
// ==========================================================
//  زينة ستور — تنظيف الصور والفيديوهات (نسخة أولى / آمنة)
// Goal: حذف الملفات التي لم يعد المتجر يحتاجها لتوفير مساحة القرص
//  - الافتراضي: وضع تجريبي (DRY RUN) لا يحذف أي ملف
//  - للتطبيق الفعلي:  node scripts/cleanup-uploads.mjs --apply
//  - ملاحظة: التطوير التفصيلي لهذه الإضافة سيكون في مهمة لاحقة بإذن العميل
// ==========================================================
import { readdir, stat, unlink } from "node:fs/promises";
import { join, extname } from "node:path";

const MEDIA_DIR = process.env.MEDIA_DIR || "/app/public/products";
const MAX_AGE_DAYS = Number(process.env.CLEANUP_MAX_AGE_DAYS || 30);
const APPLY = process.argv.includes("--apply");

const MEDIA_EXT = new Set([
  ".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif",
  ".mp4", ".mov", ".webm", ".m4v",
]);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else if (MEDIA_EXT.has(extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  const files = await walk(MEDIA_DIR);
  const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

  let candidates = 0;
  let bytes = 0;

  for (const file of files) {
    const info = await stat(file).catch(() => null);
    if (!info) continue;
    if (info.mtimeMs >= cutoff) continue; // حديث — يُترك

    candidates += 1;
    bytes += info.size;

    if (APPLY) {
      await unlink(file).catch(() => {});
    }
  }

  const mb = (bytes / 1024 / 1024).toFixed(1);
  console.log(
    `[cleanup] الملفات القديمة (>${MAX_AGE_DAYS} يوم): ${candidates} | الحجم: ${mb} MB | الوضع: ${
      APPLY ? "تطبيق فعلي" : "تجريبي (لم يُحذف شيء)"
    }`,
  );

  if (!APPLY && candidates > 0) {
    console.log("[cleanup] لتطبيق الحذف: node scripts/cleanup-uploads.mjs --apply");
  }
}

main().catch((error) => {
  console.error("[cleanup] فشل:", error?.message || error);
  process.exit(1);
});
