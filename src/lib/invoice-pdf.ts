/**
 * رسم فاتورة مبيعات زينة ستور على PDF — نسخة معتمدة من النموذج المعزول.
 * الهوية: هيدر فحمي، بطاقة بيج، جدول خوخي، مجاميع، ختم المتجر، عنوان + شريط برتقالي.
 * المسؤول عن جلب البيانات وصلاحية التحميل يبقى في Route API — هذه الوحدة رسم فقط.
 */
import path from "node:path";
import PDFDocument from "pdfkit";

type PdfDoc = InstanceType<typeof PDFDocument>;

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
  dash: "#C9A962",
};

/** خط الجزيرة 360 — المصدر الوحيد لكل نصوص الفاتورة (عادي + عريض). */
const FONT = "Zenia";
const FONT_BOLD = "Zenia-Bold";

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
}

export function money(value: number): string {
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ر.ي`;
}

export function dateText(value: Date | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("ar-YE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(value);
}

/** رسم الفاتورة كاملة على صفحة A4 واحدة. */
export function renderInvoicePdf(doc: PdfDoc, data: InvoicePdfData): void {
  const W = doc.page.width;
  const H = doc.page.height;
  const M = 34;
  const contentW = W - M * 2;

  const fontDir = path.join(process.cwd(), "public", "fonts", "خط الجزيرة 360");
  doc.registerFont(FONT, path.join(fontDir, "AlJazeera360NewRegular.ttf"));
  doc.registerFont(FONT_BOLD, path.join(fontDir, "AlJazeera360NewBold.ttf"));
  doc.font(FONT);

  const brandDir = path.join(process.cwd(), "public", "brand");
  const logo = path.join(brandDir, "invoice-logo.png");
  const bottle = path.join(brandDir, "invoice-bottle.png");
  const seal = path.join(brandDir, "invoice-seal.png");

  /* ---------- الهيدر الداكن ---------- */
  doc.rect(0, 0, W, 150).fill(C.ink);

  doc.font(FONT).fontSize(22).fillColor(C.white).text("zenia", M, 28, {
    width: 150,
    align: "left",
  });

  try {
    doc.image(bottle, M + 4, 62, { width: 34, height: 34 });
    doc
      .fontSize(7)
      .fillColor("#efe7da")
      .text("zenia\nSHOP WITH US\nwww.zeiniastorey.com", M + 42, 64, {
        width: 130,
        align: "left",
        lineGap: 1,
      });
  } catch {
    /* الصورة مكمّلة — لا تكسر الفاتورة */
  }

  try {
    doc.image(logo, W / 2 - 38, 24, { width: 76, height: 76 });
  } catch {
    /* الشعار مكمّل */
  }

  doc
    .font(FONT_BOLD)
    .fontSize(26)
    .fillColor(C.white)
    .text("فاتورة", W - M - 170, 26, { width: 170, align: "right" });
  doc.fontSize(26).text("مبيعات", W - M - 170, 58, { width: 170, align: "right" });

  /* ---------- بطاقة البيانات ---------- */
  doc.roundedRect(M, 128, contentW, 78, 12).fill(C.cream);

  doc.font(FONT).fontSize(8).fillColor(C.muted);
  doc.text(`الرقم: ${data.invoiceNumber}`, W - M - 210, 142, {
    width: 210,
    align: "right",
  });
  doc.text(`التاريخ: ${dateText(data.issuedAt || data.createdAt)}`, W - M - 210, 158, {
    width: 210,
    align: "right",
  });

  // أيقونات تواصل دائرية مبسّطة
  const socials = ["و", "f", "◉", "د"];
  const socialStart = W / 2 - (socials.length * 15) / 2;
  socials.forEach((s, i) => {
    doc
      .circle(socialStart + i * 15 + 6, 152, 6)
      .lineWidth(1)
      .strokeColor(C.orange)
      .stroke();
    doc
      .fontSize(7)
      .fillColor(C.orange)
      .text(s, socialStart + i * 15 + 1, 149, { width: 10, align: "center" });
  });

  // نقداً / آجل
  const payCx = M + 96;
  doc
    .roundedRect(payCx - 92, 139, 92, 26, 13)
    .lineWidth(1)
    .strokeColor(C.orange)
    .stroke();
  const cash = !data.paymentMethod || data.paymentMethod === "cod";
  const circle = (x: number, on: boolean) => {
    doc.circle(x, 152, 4).lineWidth(1).strokeColor(C.orange).stroke();
    if (on) doc.circle(x, 152, 2).fill(C.orange);
  };
  circle(payCx - 78, cash);
  doc.fontSize(7).fillColor(C.brown).text("نقداً", payCx - 72, 148, { width: 34, align: "right" });
  circle(payCx - 28, !cash);
  doc.fontSize(7).fillColor(C.brown).text("آجل", payCx - 22, 148, { width: 24, align: "right" });

  // سطر بيانات العميل
  doc.fontSize(7.5).fillColor(C.muted);
  const infoY = 174;
  const cellW = contentW / 4;
  doc.text(`الاسم: ${data.customerName}`, W - M, infoY, { width: cellW, align: "right" });
  doc.text(`البريد: ${data.customerEmail || "—"}`, W - M - cellW, infoY, { width: cellW, align: "right" });
  doc.text(`العنوان: ${data.customerAddress || "—"}`, W - M - cellW * 2, infoY, { width: cellW, align: "right" });
  doc.text(`نوع الطلب: ${data.orderType}`, W - M - cellW * 3, infoY, { width: cellW, align: "right" });

  /* ---------- فاصل + المطلوب من ---------- */
  doc
    .moveTo(M, 222)
    .lineTo(W - M, 222)
    .dash(2, { space: 3 })
    .strokeColor(C.gold)
    .stroke();
  doc.undash();

  doc.font(FONT_BOLD).fontSize(10).fillColor(C.brown);
  doc.text("المطلوب من الأخ/ت:", W - M, 230, { width: 120, align: "right" });
  doc.font(FONT).fillColor(C.orange);
  doc.text(data.customerName, W - M - 124, 230, { width: 220, align: "right" });

  /* ---------- الجدول ---------- */
  const tableY = 250;
  const cols = [
    { label: "سعر الكمية", w: contentW * 0.15 },
    { label: "سعر الواحدة", w: contentW * 0.15 },
    { label: "العدد", w: contentW * 0.15 },
    { label: "التفاصيل", w: contentW * 0.55 },
  ];
  //cols[0] اليمين، cols[3] اليسار
  let x = M + contentW - cols[0]!.w;
  const colX: number[] = [];
  for (const col of cols) {
    colX.push(x);
    x -= col.w;
  }

  doc.roundedRect(M, tableY, contentW, 20, 4).fill(C.peach);
  doc.font(FONT_BOLD).fontSize(8).fillColor(C.brown);
  cols.forEach((col, i) => {
    doc.text(col.label, colX[i]!, tableY + 6, {
      width: col.w,
      align: i === 3 ? "right" : "center",
    });
  });

  const rowH = data.items.length > 10 ? 13 : 17;
  let y = tableY + 23;
  for (const item of data.items) {
    doc
      .moveTo(M, y + rowH - 3)
      .lineTo(W - M, y + rowH - 3)
      .dash(2, { space: 3 })
      .strokeColor(C.dash)
      .stroke();
    doc.undash();

    doc.font(FONT).fontSize(8).fillColor("#4a4138");
    doc.text(money(item.price * item.quantity), colX[0]!, y + 4, {
      width: cols[0]!.w,
      align: "center",
    });
    doc.text(money(item.price), colX[1]!, y + 4, {
      width: cols[1]!.w,
      align: "center",
    });
    doc.text(String(item.quantity), colX[2]!, y + 4, {
      width: cols[2]!.w,
      align: "center",
    });
    doc.text(
      `${item.nameAr}${item.sku ? ` (${item.sku})` : ""}`,
      M + 4,
      y + 4,
      { width: cols[3]!.w - 8, align: "right" },
    );
    y += rowH;
  }

  // صفوف فارغة حتى يبدو الجدول مكتملاً كالنموذج
  const emptyRows = Math.max(0, 7 - data.items.length);
  for (let i = 0; i < emptyRows; i++) {
    doc
      .moveTo(M, y + rowH - 3)
      .lineTo(W - M, y + rowH - 3)
      .dash(2, { space: 3 })
      .strokeColor(C.dash)
      .stroke();
    doc.undash();
    y += rowH;
  }

  /* ---------- المجاميع والدفع ---------- */
  const totalsY = Math.min(y + 10, H - 230);
  doc.font(FONT_BOLD).fontSize(8).fillColor(C.brown);
  const boxW = 92;
  const boxX = M + 70;
  const totals = [
    ["المجموع الفرعي", money(data.subtotal)],
    ["الضريبة (0%)", "0"],
    ["المجموع الكلي", money(data.total)],
  ];
  totals.forEach(([label, value], i) => {
    const yy = totalsY + i * 20;
    doc.text(`${label} :`, boxX + boxW + 6, yy + 3, { width: 100, align: "right" });
    doc.rect(boxX, yy, boxW, 16).lineWidth(1).strokeColor(C.ink).stroke();
    doc.font(FONT).fontSize(8).fillColor(C.brown).text(value, boxX, yy + 4, {
      width: boxW,
      align: "center",
    });
    doc.font(FONT_BOLD).fillColor(C.brown);
  });

  const payX = M;
  const payY = totalsY;
  doc.font(FONT_BOLD).fontSize(8).fillColor(C.brown).text("معلومات الدفع:", payX + 110, payY, {
    width: 110,
    align: "right",
  });
  doc
    .roundedRect(payX + 40, payY + 14, 42, 14, 7)
    .fill(cash ? C.orange : C.ink);
  doc
    .roundedRect(payX + 86, payY + 14, 48, 14, 7)
    .fill(cash ? C.ink : C.orange);
  doc.font(FONT).fontSize(7).fillColor(C.white).text("كاش", payX + 40, payY + 17, {
    width: 42,
    align: "center",
  });
  doc.text("حساب", payX + 86, payY + 17, { width: 48, align: "center" });

  doc.fontSize(8).fillColor(C.muted);
  const method =
    data.paymentMethod === "cod"
      ? "الدفع عند الاستلام"
      : data.paymentMethod === "wallet"
        ? "محفظة/بنك"
        : data.paymentMethod === "transfer"
          ? "حوالة مالية"
          : "—";
  doc.text(`طريقة الدفع: ${method}`, payX + 130, payY + 18, { width: 130, align: "right" });
  doc.text(`المبلغ: ${money(data.total)}`, payX + 130, payY + 32, { width: 130, align: "right" });
  doc.text(`حالة الدفع: ${data.paymentStatus}`, payX + 130, payY + 46, { width: 130, align: "right" });

  /* ---------- التوقيعات والختم ---------- */
  const signY = Math.min(totalsY + 95, H - 130);
  doc.font(FONT_BOLD).fontSize(8).fillColor(C.brown);
  doc.text("توقيع العميل :", W - M, signY, { width: 90, align: "right" });
  doc
    .moveTo(W - M - 120, signY + 12)
    .lineTo(W - M, signY + 12)
    .strokeColor(C.gold)
    .stroke();

  try {
    doc.image(seal, M + 30, signY - 18, { width: 66, height: 66 });
    doc.font(FONT).fontSize(7).fillColor(C.muted).text("توقيع المتجر — الختم المعتمد", M, signY + 50, {
      width: 130,
      align: "center",
    });
  } catch {
    /* الختم مكمّل */
  }

  /* ---------- العنوان فوق الشريط البرتقالي ---------- */
  const addressY = H - 74;
  doc.rect(0, addressY - 16, W, 16).fill(C.cream);
  doc.font(FONT_BOLD).fontSize(8).fillColor(C.brown).text(
    "صنعاء — باب السلام الرئيسي — جوار الأكوج للصرافة",
    M,
    addressY - 12,
    { width: contentW, align: "center" },
  );
  doc.font(FONT).fontSize(7).fillColor(C.muted).text("للتواصل معنا +967 780 655 615", M, addressY - 2, {
    width: contentW,
    align: "center",
  });

  // شريط برتقالي مائل
  doc
    .moveTo(0, H - 32)
    .lineTo(W, H - 40)
    .lineTo(W, H)
    .lineTo(0, H)
    .closePath()
    .fill(C.orange);
}
