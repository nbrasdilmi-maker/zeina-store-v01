import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { renderInvoicePdf } from "@/lib/invoice-pdf";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ orderId: string }>;
}

const PAYMENT_STATUS_AR: Record<string, string> = {
  PAID: "مدفوع",
  PENDING: "قيد الانتظار",
  FAILED: "فشل",
  REFUNDED: "مُسترد",
  PARTIAL: "جزئي",
};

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
      address: true,
      source: true,
      deliveryStatus: true,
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

  const doc = new PDFDocument({ size: "A4", margin: 34 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve) => doc.on("end", resolve));

  const subtotal = order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const invoiceNumber = order.invoice?.number || `INV-${order.id.slice(-8).toUpperCase()}`;

  renderInvoicePdf(doc, {
    invoiceNumber,
    issuedAt: order.invoice?.issuedAt ?? null,
    createdAt: order.createdAt,
    customerName: order.customer.name,
    customerEmail: order.customer.email || "",
    customerAddress: order.address || "",
    orderType: order.source === "POS" ? "بيع مباشر" : "طلب أونلاين",
    items: order.items.map((item) => ({
      nameAr: item.product.nameAr,
      sku: item.product.sku,
      price: item.price,
      quantity: item.quantity,
    })),
    subtotal,
    total: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: PAYMENT_STATUS_AR[String(order.paymentStatus)] || String(order.paymentStatus),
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
