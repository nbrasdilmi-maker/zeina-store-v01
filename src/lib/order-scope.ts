import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

/** Minimal identity shape returned by verifyAuth(). */
export type OrderScopeUser = {
  id: string;
  role: string;
};

type OrderScopeFilters = {
  status?: string | null;
  customerId?: string | null;
  agentId?: string | null;
};

const ORDER_STATUSES = [
  "PENDING",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
] as const;

export class OrderScopeError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.name = "OrderScopeError";
    this.status = status;
  }
}

/**
 * Build the only safe `where` clause for `GET /api/orders`.
 *
 * - ADMIN: everything (optional filters honoured).
 * - CUSTOMER: only own orders (client-supplied customerId is ignored).
 * - AGENT: only orders assigned to them.
 * - DELIVERY_AGENT: only orders assigned to them for delivery.
 * - MERCHANT: only orders containing at least one of their products.
 * - anything else (e.g. GUEST): forbidden.
 *
 * Returns `null` when the identity is valid but owns no queryable scope
 * (e.g. a merchant without a merchant profile) so the caller can answer
 * with an empty list instead of the whole table.
 */
export async function buildOrderScope(
  user: OrderScopeUser,
  filters: OrderScopeFilters = {},
): Promise<Prisma.OrderWhereInput | null> {
  if (
    filters.status &&
    !ORDER_STATUSES.includes(filters.status as (typeof ORDER_STATUSES)[number])
  ) {
    throw new OrderScopeError("حالة الطلب غير صحيحة", 400);
  }

  const where: Prisma.OrderWhereInput = {};
  if (filters.status) {
    where.status = filters.status as (typeof ORDER_STATUSES)[number];
  }

  switch (user.role) {
    case "ADMIN":
      if (filters.customerId) where.customerId = filters.customerId;
      if (filters.agentId) where.agentId = filters.agentId;
      return where;

    case "CUSTOMER":
      where.customerId = user.id;
      return where;

    case "AGENT":
      where.agentId = user.id;
      return where;

    case "DELIVERY_AGENT":
      where.deliveryAgentId = user.id;
      return where;

    case "MERCHANT": {
      const merchant = await db.merchant.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!merchant) return null;
      where.items = { some: { product: { merchantId: merchant.id } } };
      return where;
    }

    default:
      throw new OrderScopeError("غير مصرح", 403);
  }
}

/**
 * Payment details are only decrypted for the platform admin and for the
 * customer who owns the order. Agents, merchants and delivery agents may
 * fulfil the order but must not read payment secrets.
 */
export function canViewOrderPayment(
  user: OrderScopeUser,
  orderCustomerId: string,
): boolean {
  return (
    user.role === "ADMIN" ||
    (user.role === "CUSTOMER" && orderCustomerId === user.id)
  );
}
