/**
 * رسم فاتورة مبيعات زينة ستور — مطابق للنسخة المعزولة المعتمدة.
 * كل الإحداثيات محسوبة من A4 بالمليمتر ثم محوّلة إلى نقاط PDF.
 * لا خطوط أخرى غير خط الجزيرة 360 الموجود في public/fonts/خط الجزيرة 360.
 *
 * النص العربي: محرك fontkit يشكّل الحروف ذاتياً عند الرسم، لكن ترتيب
 * الاتجاه بين العربية واللاتينية يبقى علينا — لذا تُرسم التسميات العربية
 * والقيم اللاتينية (أرقام، بريد، رقم فاتورة) مقاطعَ منفصلة الاتجاه عبر
 * drawSegs، ولا يُعكس أي نص يدوياً.
 */
import path from "node:path";
import PDFDocument from "pdfkit";
import { createVisualRuns } from "rtl-pdf";

type PdfDoc = InstanceType<typeof PDFDocument>;

const PT_PER_MM = 72 / 25.4;
const mm = (value: number) => value * PT_PER_MM;

const FONT = "Zenia";
const FONT_BOLD = "Zenia-Bold";

const C = {
  ink: "#24211F",
  cream: "#FFF7EC",
  paper: "#FFFDF8",
  peach: "#F6DFC8",
  orange: "#F06A3E",
  brown: "#3D3021",
  muted: "#8B7355",
  gold: "#C9A962",
  white: "#FFFFFF",
};

export interface InvoicePdfItem {
  nameAr: string;
  sku?: string | null;
  price: number;
  quantity: number;
}

export interface InvoicePdfData {
  invoiceNumber: string;
  issuedAt: Date | null;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  orderType: string;
  items: InvoicePdfItem[];
  subtotal: number;
  total: number;
  paymentMethod: string | null;
  paymentStatus: string;
  paymentInfo: {
    accountTitle: string;
    accountNumber: string;
    accountName: string;
    bankName: string;
    transferNumber: string;
    recipientName: string;
    recipientPhone: string;
  };
}

/** رقم بأرقام لاتينية وفواصل آلاف — كما في نموذج الفاتورة المعتمد. */
export function numText(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function money(value: number): string {
  return `${numText(value)} ر.ي`;
}

export function dateText(value: Date | null): string {
  if (!value) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(value.getDate())} / ${pad(value.getMonth() + 1)} / ${value.getFullYear()}`;
}

/* ---------------- النص العربي: تشكيل + ترتيب بصري + مقاطع منفصلة ---------------- */

/**
 * تشكيل النص العربي وتحويله لترتيب العرض البصري (من اليسار لليمين فيزيائياً)
 * ليرسمه pdfkit كما تُقرأ العربية. للنصوص العربية الخالصة فقط — المختلط
 * يُقسَّم مقاطع (seg) حتى لا تنعكس الأرقام والإنجليزي داخله.
 */
export function shapeArabic(text: string): string {
  // التشكيل يتم داخل fontkit عند الرسم من النص المنطقي. التشكيل اليدوي
  // بأشكال العرض (Presentation Forms) لا يصلح هنا لأن خط الجزيرة 360
  // لا يضمّن تلك الحروف فتظهر مربعات فارغة. الاتجاه البصري للمختلط
  // العربي/اللاتيني يُضبط بفصل المقاطع (drawSegs) لا بعكس الحروف.
  return text;
}

function setupText(doc: PdfDoc, size: number, font: string, color: string) {
  doc.font(font).fontSize(size).fillColor(color);
}

/** ترميز نص منطقي كسلسلة سداسية UTF-16BE لخاصية /ActualText. */
function actualTextHex(text: string): string {
  let hex = "FEFF";
  for (let i = 0; i < text.length; i++) {
    hex += text.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  }
  return `<${hex}>`;
}

/**
 * رسم سطر منطقي واحد (عربي مختلط باللاتيني والأرقام) بترتيب بصري
 * BiDi صحيح عبر createVisualRuns من rtl-pdf، مع تغليف السطر كاملاً
 * بعلامة /ActualText تحمل النص المنطقي الأصلي — فيظهر صحيحاً على
 * الصفحة ويُنسخ ويُستخرج بالترتيب المنطقي الصحيح أيضاً.
 * anchorX حسب align: حافة يمين للـright، المركز للـcenter، يسار للـleft.
 * يعيد العرض الكلي المقاس للسطر.
 */
function drawLine(
  doc: PdfDoc,
  logicalText: string,
  anchorX: number,
  y: number,
  size: number,
  font: string = FONT,
  color: string = C.brown,
  align: "right" | "center" | "left" = "right",
): number {
  setupText(doc, size, font, color);
  const runs = createVisualRuns(logicalText);
  const widths = runs.map((r) => doc.widthOfString(r.text));
  const total = widths.reduce((a, b) => a + b, 0);
  let cursor =
    align === "right" ? anchorX - total : align === "center" ? anchorX - total / 2 : anchorX;
  doc.addContent(`/Span <</ActualText ${actualTextHex(logicalText)}>> BDC`);
  runs.forEach((run, i) => {
    doc.text(run.text, cursor, y, { width: widths[i], align: "left", lineBreak: false });
    cursor += widths[i]!;
  });
  doc.addContent("EMC");
  return total;
}

/** كتابة يمينية لتسمية (غلاف فوق drawLine) — rightX هي الحافة اليمنى. */
function rtl(
  doc: PdfDoc,
  text: string,
  rightX: number,
  y: number,
  _width: number,
  size: number,
  font: string = FONT,
  color: string = C.brown,
) {
  drawLine(doc, text, rightX, y, size, font, color, "right");
}

/* دوال المقاطع القديمة (drawSegs) أُزيلت — حلّت محلها drawLine عبر createVisualRuns. */

/* دوال المقاطع القديمة (drawSegsCentered) أُزيلت — حلّت محلها drawLine. */

/* moneySegs أُزيلت — المبالغ تُرسم الآن كسطر منطقي واحد عبر drawLine. */

/* أيقونات التواصل صور PNG مولّدة من مسارات SVG نموذج الفاتورة المعتمد
   (public/brand/social-*.png) لتبقى مطابقة له تماماً. */

export function renderInvoicePdf(doc: PdfDoc, data: InvoicePdfData): void {
  const W = doc.page.width;
  const H = doc.page.height;
  const left = mm(12);
  const right = W - mm(12);
  const contentW = right - left;

  const fontDir = path.join(process.cwd(), "public", "fonts", "خط الجزيرة 360");
  doc.registerFont(FONT, path.join(fontDir, "AlJazeera360NewRegular.ttf"));
  doc.registerFont(FONT_BOLD, path.join(fontDir, "AlJazeera360NewBold.ttf"));
  doc.font(FONT);

  const brandDir = path.join(process.cwd(), "public", "brand");
  const logo = path.join(brandDir, "invoice-logo-white.png");
  const bottle = path.join(brandDir, "invoice-bottle.png");
  const seal = path.join(brandDir, "invoice-seal.png");
  const watermark = path.join(brandDir, "invoice-watermark.png");

  /* ---------- الهيدر (56mm) ---------- */
  doc.rect(0, 0, W, mm(56)).fill(C.ink);

  rtl(doc, "فاتورة", right, mm(9), mm(58), 36, FONT_BOLD, C.white);
  rtl(doc, "مبيعات", right, mm(22), mm(58), 36, FONT_BOLD, C.white);

  try {
    doc.image(logo, W / 2 - mm(23), mm(9), { width: mm(46), height: mm(46) });
  } catch {
    /* مكمّل */
  }

  doc.font(FONT).fontSize(28).fillColor(C.white).text("zenia", left, mm(9), {
    width: mm(40),
    align: "left",
  });
  try {
    doc.image(bottle, left + mm(1), mm(18), { width: mm(15), height: mm(15) });
  } catch {
    /* مكمّل */
  }
  doc.font(FONT).fontSize(7).fillColor("#efe7da").text(
    "zenia\nSHOP WITH US\nwww.zeinastorey.com",
    left + mm(17),
    mm(19),
    { width: mm(32), align: "left", lineGap: 1 },
  );

  /* ---------- بطاقة البيانات ---------- */
  const cardY = mm(40); // 56mm - 16mm تداخل
  const cardH = mm(31);
  // بطاقة البيانات: انحناء علوي كبير (16مم) وسفلي أصغر (10مم) كالنموذج
  {
    const rT = mm(16);
    const rB = mm(10);
    doc
      .moveTo(left + rT, cardY)
      .lineTo(left + contentW - rT, cardY)
      .quadraticCurveTo(left + contentW, cardY, left + contentW, cardY + rT)
      .lineTo(left + contentW, cardY + cardH - rB)
      .quadraticCurveTo(left + contentW, cardY + cardH, left + contentW - rB, cardY + cardH)
      .lineTo(left + rB, cardY + cardH)
      .quadraticCurveTo(left, cardY + cardH, left, cardY + cardH - rB)
      .lineTo(left, cardY + rT)
      .quadraticCurveTo(left, cardY, left + rT, cardY)
      .closePath()
      .fill(C.cream);
  }

  drawLine(doc, `الرقم: ${data.invoiceNumber}`, right - mm(10), cardY + mm(3), 9, FONT, C.muted, "right");
  drawLine(doc, `التاريخ: ${dateText(data.issuedAt || data.createdAt)} م`, right - mm(10), cardY + mm(10), 9, FONT, C.muted, "right");

  const socials = ["facebook", "whatsapp", "instagram", "tiktok"];
  socials.forEach((kind, i) => {
    // فيسبوك أولاً منطقياً فيظهر يميناً كما في النموذج، بتباعد لا يتداخل
    const cx = W / 2 + (1.5 - i) * mm(7.5);
    const cy = cardY + mm(11);
    const r = mm(3);
    doc.circle(cx, cy, r).lineWidth(0.8).strokeColor(C.orange).stroke();
    try {
      doc.image(path.join(brandDir, `social-${kind}.png`), cx - mm(1.9), cy - mm(1.9), {
        width: mm(3.8),
        height: mm(3.8),
      });
    } catch {
      /* مكمّل */
    }
  });

  const cash = !data.paymentMethod || data.paymentMethod === "cod";
  // قرص نقداً/آجل من حالة الدفع: مدفوع = نقداً ممتلئ، غير ذلك = آجل
  const paidNow = /PAID|مدفوع/.test(data.paymentStatus);
  const toggleX = left + mm(12);
  const toggleY = cardY + mm(4);
  doc.roundedRect(toggleX, toggleY, mm(38), mm(7), mm(3.5)).lineWidth(0.8).strokeColor(C.orange).stroke();
  const dot = (x: number, on: boolean) => {
    doc.circle(x, toggleY + mm(3.5), mm(1.1)).lineWidth(0.8).strokeColor(C.orange).stroke();
    if (on) doc.circle(x, toggleY + mm(3.5), mm(0.55)).fill(C.orange);
  };
  // نقداً أولاً منطقياً فيظهر يميناً كما في النموذج، وآجل يساره
  dot(toggleX + mm(23), paidNow);
  rtl(doc, "نقداً", toggleX + mm(37), toggleY + mm(2.2), mm(12), 7, FONT, C.brown);
  dot(toggleX + mm(4), !paidNow);
  rtl(doc, "آجل", toggleX + mm(17), toggleY + mm(2.2), mm(9), 7, FONT, C.brown);

  const cellW = (contentW - mm(20)) / 4;
  const infoY = cardY + mm(19);
  const customerLines = [
    `الاسم: ${data.customerName}`,
    `البريد: ${data.customerEmail || "—"}`,
    `العنوان: ${data.customerAddress || "—"}`,
    `نوع الطلب: ${data.orderType}`,
  ];
  customerLines.forEach((line, i) => {
    drawLine(doc, line, right - mm(10) - i * cellW, infoY, 9, FONT, C.muted, "right");
  });

  /* ---------- فاصل + المطلوب من ---------- */
  const dottedY = cardY + cardH + mm(7);
  doc.moveTo(left, dottedY).lineTo(right, dottedY).dash(2, { space: 3 }).strokeColor(C.gold).stroke();
  doc.undash();

  const toY = dottedY + mm(4);
  const toLabelW = drawLine(doc, "المطلوب من الأخ/ت:", right, toY, 11, FONT_BOLD, C.brown, "right");
  drawLine(doc, data.customerName, right - toLabelW - 8, toY, 11, FONT, C.orange, "right");

  /* ---------- الجدول ---------- */
  const tableY = toY + mm(8);
  const cols = [
    { label: "سعر الكمية", w: contentW * 0.18 },
    { label: "سعر الواحدة", w: contentW * 0.18 },
    { label: "العدد", w: contentW * 0.18 },
    { label: "التفاصيل", w: contentW * 0.46 },
  ];
  const colX: number[] = [];
  let cursor = right;
  for (const col of cols) {
    cursor -= col.w;
    colX.push(cursor);
  }

  doc.roundedRect(left, tableY, contentW, mm(7), mm(1.5)).fill(C.peach);
  
  // --- التعديل: استخدام rtl أو drawSegsCentered لضمان الترتيب الصحيح للعناوين ---
  cols.forEach((col, i) => {
    if (i === 3) {
      // العمود الأخير (التفاصيل) محاذاة لليمين
      rtl(doc, col.label, colX[i]! + col.w, tableY + mm(1.9), col.w, 9, FONT_BOLD, C.brown);
    } else {
      // الأعمدة الأخرى متمركزة
      drawLine(doc, col.label, colX[i]! + col.w / 2, tableY + mm(1.9), 9, FONT_BOLD, C.brown, "center");
    }
  });

  const rowCount = Math.max(8, data.items.length);
  const rowH = Math.min(mm(10), mm(78) / rowCount);
  let y = tableY + mm(8);
  for (let i = 0; i < rowCount; i++) {
    doc.moveTo(left, y + rowH - mm(0.6)).lineTo(right, y + rowH - mm(0.6))
      .dash(2, { space: 3 }).strokeColor(C.gold).stroke();
    doc.undash();

    const item = data.items[i];
    if (item) {
      drawLine(doc, money(item.price * item.quantity), colX[0]! + cols[0]!.w / 2, y + mm(1.5), 9, FONT, "#4a4138", "center");
      drawLine(doc, money(item.price), colX[1]! + cols[1]!.w / 2, y + mm(1.5), 9, FONT, "#4a4138", "center");
      setupText(doc, 9, FONT, "#4a4138");
      doc.text(String(item.quantity), colX[2]!, y + mm(1.5), {
        width: cols[2]!.w,
        align: "center",
        lineBreak: false,
      });
      drawLine(
        doc,
        `${item.nameAr}${item.sku ? ` (${item.sku})` : ""}`,
        left + cols[3]!.w - mm(1),
        y + mm(1.5),
        9,
        FONT,
        "#4a4138",
        "right",
      );
    } else {
      setupText(doc, 9, FONT, "#4a4138");
      ["—", "—", "—"].forEach((v, k) => {
        doc.text(v, colX[k]!, y + mm(1.5), { width: cols[k]!.w, align: "center" });
      });
    }
    y += rowH;
  }

  // علامة ماء خفيفة خلف الجدول
  try {
    doc.save();
    doc.opacity(0.07);
    doc.translate(W / 2, tableY + mm(47));
    doc.rotate(-16);
    doc.image(watermark, -mm(22), -mm(22), { width: mm(44), height: mm(44) });
    doc.restore();
  } catch {
    /* مكمّل */
  }

  /* ---------- المجاميع (يمين) والدفع (يسار) ---------- */
  const totalsY = y + mm(4);
  const boxW = mm(32);
  const boxH = mm(8);
  const totalRows: Array<{ label: string; value: string }> = [
    { label: "المجموع الفرعي :", value: money(data.subtotal) },
    { label: "الضريبة (0%):", value: "0" },
    { label: "المجموع الكلي :", value: money(data.total) },
  ];
  totalRows.forEach((row, i) => {
    const yy = totalsY + i * mm(7);
    // صندوق القيمة يلاصق تسميته مباشرة (تدرّج يساري كما في النموذج)
    const labelWpx = drawLine(doc, row.label, right, yy + mm(1), 8, FONT_BOLD, C.brown, "right");
    const bx = right - labelWpx - mm(3) - boxW;
    doc.rect(bx, yy, boxW, boxH).lineWidth(0.9).strokeColor(C.ink).stroke();
    drawLine(doc, row.value, bx + boxW / 2, yy + mm(2.4), 8, FONT, C.brown, "center");
  });

  const payRight = left + mm(62);
  rtl(doc, "معلومات الدفع:", payRight, totalsY, mm(62), 8, FONT_BOLD, C.brown);
  const chipY = totalsY + mm(6);
  // كاش يميناً كما في النموذج، وحساب يساره
  doc.roundedRect(left + mm(19), chipY, mm(13), mm(5), mm(2.5)).fill(cash ? C.orange : C.ink);
  doc.roundedRect(left + mm(4), chipY, mm(14), mm(5), mm(2.5)).fill(cash ? C.ink : C.orange);
  setupText(doc, 6.5, FONT, C.white);
  
  // --- التعديل: استخدام drawSegsCentered للنصوص العربية داخل الأزرار ---
  drawLine(doc, "كاش", left + mm(19) + mm(13) / 2, chipY + mm(1.3), 6.5, FONT, C.white, "center");
  drawLine(doc, "حساب", left + mm(4) + mm(14) / 2, chipY + mm(1.3), 6.5, FONT, C.white, "center");

  const method =
    data.paymentMethod === "cod"
      ? "الدفع عند الاستلام"
      : data.paymentMethod === "wallet"
        ? "محفظة/بنك"
        : data.paymentMethod === "transfer"
          ? "حوالة مالية"
          : "—";
  drawLine(doc, `طريقة الدفع: ${method}`, payRight, totalsY + mm(8), 7, FONT, C.muted, "right");
  drawLine(doc, `المبلغ: ${money(data.total)}`, payRight, totalsY + mm(13), 7, FONT, C.muted, "right");
  drawLine(
    doc,
    `رقم الحساب: ${data.paymentInfo.accountNumber || "—"} · الاسم: ${data.paymentInfo.accountName || data.paymentInfo.recipientName || "—"}`,
    payRight,
    totalsY + mm(18),
    7,
    FONT,
    C.muted,
    "right",
  );
  const via = data.paymentInfo.bankName || data.paymentInfo.accountTitle;
  if (via) {
    drawLine(doc, `عبر المحفظة الإلكترونية: ${via}`, payRight, totalsY + mm(23), 7, FONT, C.muted, "right");
  }

  /* ---------- التوقيعات والختم (ختم المتجر يسار، توقيع العميل يمين) ---------- */
  const signY = totalsY + mm(34);
  try {
    doc.image(seal, left + mm(8), signY - mm(8), { width: mm(30), height: mm(30) });
    setupText(doc, 6, FONT, C.muted);
    
    // --- التعديل: استخدام drawSegsCentered لنص التوقيع ---
    drawLine(doc, "توقيع المتجر — الختم المعتمد", left + mm(23), signY + mm(23), 6, FONT, C.muted, "center");
    
  } catch {
    /* مكمّل */
  }
  rtl(doc, "توقيع العميل :", right, signY, mm(30), 8, FONT_BOLD, C.brown);
  doc.moveTo(right - mm(42), signY + mm(6)).lineTo(right, signY + mm(6)).strokeColor(C.gold).stroke();

  /* ---------- العنوان فوق الشريط البرتقالي ---------- */
  const addressY = H - mm(34);
  doc.rect(0, addressY - mm(10), W, mm(10)).fill(C.cream);
  setupText(doc, 7.5, FONT_BOLD, C.brown);
  
  // --- التعديل: استخدام drawSegsCentered للعنوان ---
  drawLine(doc, "صنعاء — باب السلام الرئيسي — جوار الأكوج للصرافة", W / 2, addressY - mm(8), 7.5, FONT_BOLD, C.brown, "center");

  drawLine(doc, "للتواصل معنا +967 780 655 615", W / 2, addressY - mm(2.5), 6.5, FONT, C.muted, "center");

  doc.moveTo(0, H - mm(8)).lineTo(W, H - mm(10)).lineTo(W, H).lineTo(0, H)
    .closePath().fill(C.orange);
}