/**
 * اختبار توليد فاتورة PDF بخط الجزيرة 360 (بديل Amiri).
 * Run: npx tsx scripts/test-pdf-aljazeera.ts
 * يكتب ملفاً مؤقتاً ويتحقق من وجوده وحجمه — بلا قاعدة بيانات.
 */
import assert from "node:assert";
import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import PDFDocument from "pdfkit";

async function main() {
  const fontDir = path.join(process.cwd(), "public", "fonts", "خط الجزيرة 360");
  const regular = path.join(fontDir, "AlJazeera360NewRegular.ttf");
  const bold = path.join(fontDir, "AlJazeera360NewBold.ttf");

  const outPath = path.join(os.tmpdir(), "zeina-invoice-aljazeera-test.pdf");
  const doc = new PDFDocument({ size: "A4", margin: 44 });
  const stream = createWriteStream(outPath);
  doc.pipe(stream);
  const finished = new Promise<void>((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
    doc.on("error", reject);
  });

  doc.registerFont("AlJazeera", regular);
  doc.registerFont("AlJazeera-Bold", bold);

  doc.font("AlJazeera-Bold").fontSize(20).text("زينة ستور", { align: "center" });
  doc.font("AlJazeera").fontSize(10).text("فاتورة طلب مسلَّم", { align: "center" });
  doc.moveDown();
  doc.font("AlJazeera-Bold").fontSize(11).text("بيانات العميل");
  doc.font("AlJazeera").fontSize(10).text("الاسم: محمد إبراهيم الديلمي — 777123456");
  doc.moveDown();
  doc.font("AlJazeera-Bold").fontSize(11).text("المنتجات");
  doc.font("AlJazeera").fontSize(10).text("عطر فاخر × 2 — 5,000 ر.ي");
  doc.font("AlJazeera").fontSize(10).text("كريم عناية × 1 — 3,000 ر.ي");
  doc.moveDown();
  doc.font("AlJazeera-Bold").fontSize(12).text("المجموع: 8,000 ر.ي");
  doc.font("AlJazeera").fontSize(8).text("شكراً لتسوقك من زينة ستور", { align: "center" });

  doc.end();
  await finished;

  const info = await stat(outPath);
  assert.ok(info.size > 5000, `حجم ملف الفاتورة غير كافٍ: ${info.size}`);
  console.log(`RESULT: aljazeera invoice PDF generated (${info.size} bytes) at ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
