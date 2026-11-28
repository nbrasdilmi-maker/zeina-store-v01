import { Prisma } from "@prisma/client";

/**
 * الأثر المالي Once: يُسجَّل عند تأكيد الدفع أو عند تسليم طلب «الدفع عند التسليم».
 * لا يُكتب شيء هنا قبل اكتمال الدفعة/التسليم.
 */
export async function recordPaymentAccounting(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    items: Array<{
      price: number;
      quantity: number;
      product: { merchantId?: string | null };
    }>;
  },
  confirmedBy: string | null,
): Promise<void> {
  for (const item of order.items) {
    const product = item.product;
    if (!product.merchantId) continue;
    const merchant = await tx.merchant.findUnique({
      where: { id: product.merchantId },
    });
    if (!merchant) continue;
    const itemTotal = item.price * item.quantity;
    const commission = itemTotal * (merchant.commissionAmount / 100);
    await tx.merchant.update({
      where: { id: merchant.id },
      data: {
        totalSales: { increment: itemTotal },
        totalCommission: { increment: commission },
      },
    });
  }

  const invoiceNumber = `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${order.id.slice(-8).toUpperCase()}`;
  await tx.invoice.upsert({
    where: { orderId: order.id },
    update: {},
    create: { number: invoiceNumber, orderId: order.id, issuedById: confirmedBy },
  });
}
