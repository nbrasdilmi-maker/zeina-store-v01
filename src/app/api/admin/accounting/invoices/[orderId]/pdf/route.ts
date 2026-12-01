import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import PDFDocument from "pdfkit";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ orderId: string }>;
}

function money(value: number): string {
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ر.ي`;
}

function dateText(value: Date | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("ar-YE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

/** فاتورة PDF عربية للطلبات المسلَّمة فقط — للإدارة المصرَّح لها. */
export async function GET(request: NextRequest, context: RouteParams) {
  const guard = await requirePermission(request, "manageInvoices");
  if (!guard.ok) return guard.response;

  const { orderId } = await context.params;
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      deliveredAt: true,
      paymentMethod: true,
      paymentStatus: true,
      customer: { select: { name: true, phone: true, email: true } },
      items: {
        select: {
          id: true,
          quantity: true,
          price: true,
          product: { select: { nameAr: true, sku: true } },
        },
      },
      invoice: { select: { number: true, issuedAt: true } },
    },
  });

  if (!order || !["DELIVERED", "COMPLETED"].includes(order.status)) {
    return NextResponse.json({ error: "الطلب غير موجود أو غير مسلَّم" }, { status: 404 });
  }

  const fontDir = path.join(process.cwd(), "public", "fonts");
  const doc = new PDFDocument({ size: "A4", margin: 44 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve) => doc.on("end", resolve));

  doc.registerFont("Amiri", path.join(fontDir, "Amiri-Regular.ttf"));
  doc.registerFont("Amiri-Bold", path.join(fontDir, "Amiri-Bold.ttf"));
  doc.font("Amiri");

  const margin = doc.page.margins.left;
  const contentWidth = doc.page.width - margin * 2;
  const invoiceNumber = order.invoice?.number || `INV-${order.id.slice(-8).toUpperCase()}`;

  doc.font("Amiri-Bold").fontSize(20).text("زينة ستور", { align: "center" });
  doc.font("Amiri").fontSize(10).text("فاتورة طلب مسلَّم", { align: "center" });
  doc.moveDown(0.8);

  doc.fontSize(10);
  doc.text(`رقم الفاتورة: ${invoiceNumber}`, { align: "right" });
  doc.text(`رقم الطلب: #${order.id.slice(-8)}`, { align: "right" });
  doc.text(`تاريخ الطلب: ${dateText(order.createdAt)}`, { align: "right" });
  doc.text(`تاريخ التسليم: ${dateText(order.deliveredAt)}`, { align: "right" });
  doc.text(`طريقة الدفع: ${order.paymentMethod === "cod" ? "الدفع عند التسليم" : order.paymentMethod === "wallet" ? "محفظة/بنك" : "حوالة مالية"}`, { align: "right" });
  doc.text(`حالة الدفع: ${order.paymentStatus}`, { align: "right" });
  doc.moveDown(0.6);

  doc.font("Amiri-Bold").fontSize(11).text("بيانات العميل", { align: "right" });
  doc.font("Amiri").fontSize(10);
  doc.text(`الاسم: ${order.customer.name}`, { align: "right" });
  doc.text(`الهاتف: ${order.customer.phone || "—"}`, { align: "right" });
  doc.text(`البريد: ${order.customer.email || "—"}`, { align: "right" });
  doc.moveDown(0.8);

  const col1 = contentWidth * 0.54;
  const col2 = contentWidth * 0.14;
  const col3 = contentWidth * 0.14;
  const col4 = contentWidth * 0.18;

  let y = doc.y + 6;
  doc.font("Amiri-Bold").fontSize(9);
  doc.text("المنتج", margin, y, { width: col1, align: "right" });
  doc.text("السعر", margin + col1, y, { width: col2, align: "center" });
  doc.text("الكمية", margin + col1 + col2, y, { width: col3, align: "center" });
  doc.text("الإجمالي", margin + col1 + col2 + col3, y, { width: col4, align: "left" });
  y += 20;
  doc.moveTo(margin, y).lineTo(margin + contentWidth, y).stroke();
  y += 8;

  doc.font("Amiri").fontSize(9);
  for (const item of order.items) {
    if (y > doc.page.height - 110) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    doc.text(`${item.product.nameAr}${item.product.sku ? ` (${item.product.sku})` : ""}`, margin, y, { width: col1, align: "right" });
    doc.text(money(item.price), margin + col1, y, { width: col2, align: "center" });
    doc.text(String(item.quantity), margin + col1 + col2, y, { width: col3, align: "center" });
    doc.text(money(item.price * item.quantity), margin + col1 + col2 + col3, y, { width: col4, align: "left" });
    y += 24;
  }

  y += 6;
  doc.moveTo(margin, y).lineTo(margin + contentWidth, y).stroke();
  y += 12;
  doc.font("Amiri-Bold").fontSize(12);
  doc.text(`الإجمالي: ${money(order.totalAmount)}`, margin, y, {
    width: contentWidth,
    align: "right",
  });

  doc.font("Amiri").fontSize(8).text("شكراً لتسوقك من زينة ستور", {
    align: "center",
  });

  doc.end();
  await finished;

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.INVOICE_DOWNLOADED,
    targetType: "Order",
    targetId: order.id,
    metadata: { invoiceNumber },
  });

  const pdf = Buffer.concat(chunks);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${order.id.slice(-8)}.pdf"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
