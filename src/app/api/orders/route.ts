import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { z } from "zod";
import { verifyAuth } from "@/lib/auth";
import { dispatchOrderNotifications } from "@/lib/order-notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { requirePermission } from "@/lib/admin-api";
import { encryptData, decryptData } from "@/lib/security";
import {
  buildOrderScope,
  canViewOrderPayment,
  OrderScopeError,
} from "@/lib/order-scope";
import {
  sendNotificationToAdmins,
  sendNotificationToUser,
} from "@/lib/notifications";
import { isSafeProofImage, MAX_IMAGE_CHARS } from "@/lib/proof-image";
import { recordPaymentAccounting } from "@/lib/payment-accounting";

// يُرمى داخل المعاملة عند نفاد المخزون بشكل متزامن — يُترجم إلى 400 للمستخدم.
class OutOfStockError extends Error {
  constructor(productId: string) {
    super(`الكمية المطلوبة غير متوفرة من: ${productId}`);
    this.name = "OutOfStockError";
  }
}

/** نفس شكل البيانات الذي يُعاد عند إنشاء طلب جديد. */
const ORDER_ITEMS_INCLUDE = {
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          nameAr: true,
          mainImage: true,
        },
      },
    },
  },
};

async function findExistingOrder(customerId: string, idempotencyKey: string) {
  return db.order.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
    include: ORDER_ITEMS_INCLUDE,
  });
}

function alreadyOrdered(
  order: NonNullable<Awaited<ReturnType<typeof findExistingOrder>>>,
) {
  return NextResponse.json({
    success: true,
    order,
    message: "تم استلام هذا الطلب مسبقاً",
    duplicate: true,
  });
}

// Validation schemas
const createOrderSchema = z.object({
  customerId: z.string().min(1, "معرف العميل مطلوب"),
  // F1: المفتاح إلزامي لكل طلب — بدونه لا يمكن منع التكرار على الخادم/قاعدة البيانات.
  // المتصفح يرسله مع كل محاولة؛ غيابه يعني عميلاً غير متوافق أو محاولة تجاوز.
  idempotencyKey: z
    .string()
    .min(16, "مفتاح الطلب مطلوب أو غير صالح — أعد محاولة الدفع من الصفحة")
    .max(64, "مفتاح الطلب غير صالح")
    .regex(/^[a-f0-9-]+$/i, "مفتاح الطلب غير صالح"),
  customerName: z.string().optional(),
  locationLink: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().min(1).max(100),
        price: z.number().min(0),
        color: z.string().nullable().optional(),
      }),
    )
    .min(1, "يجب إضافة منتج واحد على الأقل"),
  notes: z.string().max(500).optional(),
  address: z.string().min(2, "العنوان قصير جداً").max(200),
  phone: z.string().min(6, "رقم الهاتف غير صحيح").max(20),
  governorate: z.string().optional(),
  governorateId: z.string().optional(),
  paymentMethod: z.enum(["transfer", "wallet", "cod"]).optional(),
  paymentAccountId: z.string().optional(),
  paymentDetails: z
    .object({
      transferNumber: z.string().optional(),
      wallet: z.string().max(120).optional(),
      paymentNote: z.string().max(300).optional(),
      transferReceipt: z
        .string()
        .max(MAX_IMAGE_CHARS, "حجم صورة الإثبات كبير جداً")
        .optional()
        .refine((v) => v === undefined || isSafeProofImage(v), {
          message: "رابط إثبات الدفع غير صالح",
        }),
      proofImage: z
        .string()
        .max(MAX_IMAGE_CHARS, "حجم صورة الإثبات كبير جداً")
        .optional()
        .refine((v) => v === undefined || isSafeProofImage(v), {
          message: "رابط إثبات الدفع غير صالح",
        }),
    })
    .optional(),
});

const updateOrderSchema = z.object({
  orderId: z.string(),
  status: z
    .enum([
      "PENDING",
      "PROCESSING",
      "SHIPPED",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
    ])
    .optional(),
  agentId: z.string().optional(),
  paymentDetails: z.any().optional(),
  paymentStatus: z.enum(["PENDING", "CONFIRMED", "REJECTED"]).optional(),
  rejectionReason: z.string().trim().min(1).max(300).optional(),
});

/** المنتجات موحّدة للجميع — نُعيد المنتج كما هو. */
async function resolveProductForSession(product: any) {
  return product;
}

// Get all orders — scoped by the authenticated identity.
export async function GET(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    // عرض الإدارة للطلبات يحتاج صلاحية؛ العميل يبقى مقتصراً على طلباته.
    if (authUser.role === "ADMIN" || authUser.role === "AGENT") {
      const permGuard = await requirePermission(request, "orders.view");
      if (!permGuard.ok) return permGuard.response;
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const customerId = searchParams.get("customerId");
    const agentId = searchParams.get("agentId");

    // H2: تقسيم إلزامي — افتراضي 100 وسقف 100، مع إرجاع بيانات الصفحة.
    const limitParam = searchParams.get("limit") ?? searchParams.get("pageSize");
    const limit = Math.min(100, Math.max(1, Number(limitParam) || 100));
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const paginationArgs = { skip: (page - 1) * limit, take: limit };

    // SEC-001: never query the whole table. The scope is derived from the
    // session role and id; client-supplied ids are only honoured for ADMIN.
    const where = await buildOrderScope(authUser, {
      status,
      customerId,
      agentId,
    });

    if (!where) {
      return NextResponse.json({ orders: [] });
    }

    // AUD-1A-20: عزل التاجر على مستوى الاستجابة.
    // لا بيانات عميل، ولا عناصر تاجر آخر، ولا إجمالي الطلب الكامل.
    if (authUser.role === "MERCHANT") {
      const merchant = await db.merchant.findUnique({
        where: { userId: authUser.id },
        select: { id: true },
      });
      if (!merchant) return NextResponse.json({ orders: [] });

      const merchantOrders = await db.order.findMany({
        where,
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          createdAt: true,
          updatedAt: true,
          // عناصر متجر التاجر فقط — العزل داخل استعلام قاعدة البيانات.
          items: {
            where: { product: { merchantId: merchant.id } },
            select: {
              id: true,
              quantity: true,
              price: true,
              color: true,
              product: {
                select: {
                  id: true,
                  name: true,
                  nameAr: true,
                  mainImage: true,
                  sku: true,
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        ...paginationArgs,
      });

      const mapped = merchantOrders.map((order) => ({
        ...order,
        // مجموع بنود هذا التاجر فقط (السعر المخزّن وقت الطلب × الكمية).
        merchantSubtotal: order.items.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        ),
      }));

      const total = await db.order.count({ where });
      return NextResponse.json({
        orders: mapped,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    }

    const orders = await db.order.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
          },
        },
        agent: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                nameAr: true,
                mainImage: true,
                price: true,
                sku: true,
                merchant: {
                  select: { storeName: true },
                },
                agent: {
                  select: { name: true },
                },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      ...paginationArgs,
    });

    // فك تشفير paymentDetails للطلبات المسموح بها فقط
    const decryptedOrders = orders.map((order) => ({
      ...order,
      paymentDetails:
        canViewOrderPayment(authUser, order.customerId) && order.paymentDetails
          ? decryptData(order.paymentDetails)
          : null,
    }));

    const total = await db.order.count({ where });
    return NextResponse.json({
      orders: decryptedOrders,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    if (error instanceof OrderScopeError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Get orders error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب الطلبات" },
      { status: 500 },
    );
  }
}

// Create order (secure)
export async function POST(request: NextRequest) {
  let idempotencyKey: string | undefined;
  let customerId = "";

  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    // حد صريح على إنشاء الطلبات لكل مستخدم مسجّل (10/دقيقة) — يمنع إغراء الطلبات.
    const orderRate = await checkRateLimit(`orders_create:${authUser.id}`, 10, 60);
    if (!orderRate.allowed) {
      return NextResponse.json(
        { error: "تم تجاوز عدد الطلبات المسموحة، حاول بعد قليل" },
        {
          status: 429,
          headers: { "Retry-After": String(orderRate.retryAfterSeconds) },
        },
      );
    }

    const body = await request.json();

    // Validate input
    const validatedData = createOrderSchema.parse(body);
    idempotencyKey = validatedData.idempotencyKey;

    // الدفع بالمحفظة يتطلب صورة إثبات — حيث لا يوجد رقم حوالة يُراجَع.
    if (
      validatedData.paymentMethod === "wallet" &&
      !validatedData.paymentDetails?.proofImage
    ) {
      return NextResponse.json(
        { error: "يرجى رفع صورة إثبات التحويل لإتمام الدفع بالمحفظة" },
        { status: 400 },
      );
    }

    // الحساب المالي المختار يجب أن يكون موجوداً ونشطاً داخل إعدادات الأدمن.
    let selectedAccountTitle: string | null = null;
    if (validatedData.paymentAccountId) {
      const account = await db.paymentAccount.findFirst({
        where: {
          id: validatedData.paymentAccountId,
          isActive: true,
        },
        select: { id: true, title: true },
      });
      if (!account) {
        return NextResponse.json(
          { error: "حساب الدفع المختار غير متاح حالياً" },
          { status: 400 },
        );
      }
      selectedAccountTitle = account.title;
    }

    // الطلب يتطلّب حساباً مسجّلاً أو تسجيل دخول — لا شراء كزائر.
    if (!authUser) {
      return NextResponse.json(
        { error: "لإتمام الطلب، يرجى إنشاء حساب أو تسجيل الدخول" },
        { status: 401 },
      );
    }

    // صاحب الطلب هو صاحب التوكن دائماً (منع انتحال هوية عميل آخر)
    customerId = authUser.id;

    // نفس المفتاح لنفس العميل ⇒ إعادة الطلب الأصلي بلا خصم مخزون جديد.
    if (idempotencyKey) {
      const existing = await findExistingOrder(customerId, idempotencyKey);
      if (existing) return alreadyOrdered(existing);
    }

    // Verify customer exists
    const customer = await db.user.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
    }

    // M6: استعلام واحد لكل المنتجات بدل استعلام لكل عنصر (N+1).
    const productIds = [
      ...new Set(validatedData.items.map((item) => item.productId)),
    ];
    const sourceProducts = await db.product.findMany({
      where: { id: { in: productIds } },
    });
    const productsById = new Map(
      sourceProducts.map((product) => [product.id, product]),
    );

    // Verify all products and calculate total
    let totalAmount = 0;
    const orderItems: Array<{
      productId: string;
      quantity: number;
      price: number;
      color?: string | null;
    }> = [];

    for (const item of validatedData.items) {
      const sourceProduct = productsById.get(item.productId);

      if (!sourceProduct) {
        return NextResponse.json(
          {
            error: `المنتج غير موجود: ${item.productId}`,
          },
          { status: 404 },
        );
      }

      const product = await resolveProductForSession(sourceProduct);

      if (!product) {
        return NextResponse.json(
          {
            error: `المنتج غير متاح في جلستك الحالية: ${sourceProduct.nameAr}. يرجى تحديث السلة ثم المحاولة مرة أخرى.`,
          },
          { status: 400 },
        );
      }

      if (!product.isActive) {
        return NextResponse.json(
          {
            error: `المنتج غير متوفر: ${product.nameAr}`,
          },
          { status: 400 },
        );
      }

      if (product.stock < item.quantity) {
        return NextResponse.json(
          {
            error: `الكمية المطلوبة غير متوفرة من: ${product.nameAr}`,
          },
          { status: 400 },
        );
      }

      // السعر يُؤخذ من قاعدة البيانات (security) — الخصم معلّق ولا يُطبَّق.
      const itemTotal = product.price * item.quantity;
      totalAmount += itemTotal;

      orderItems.push({
        productId: product.id,
        quantity: item.quantity,
        price: product.price,
        color: item.color,
      });
    }

    // رسوم التوصيل تُقرأ دائماً من قاعدة البيانات عند اختيار المحافظة،
    // وإلا تكون صفراً ويُحددها الأدمن لاحقاً عند إسناد الطلب للكابتن.
    let selectedGovernorateId: string | null = null;
    let deliveryFee = 0;
    let orderGovernorate = validatedData.governorate ?? null;

    if (validatedData.governorateId) {
      const governorate = await db.governorate.findFirst({
        where: { id: validatedData.governorateId, isActive: true },
        select: { id: true, nameAr: true, deliveryFee: true },
      });
      if (!governorate) {
        return NextResponse.json(
          { error: "المحافظة المختارة غير متاحة حالياً. يرجى اختيار محافظة أخرى." },
          { status: 400 },
        );
      }
      selectedGovernorateId = governorate.id;
      deliveryFee = governorate.deliveryFee;
      orderGovernorate = governorate.nameAr;
    }
    totalAmount += deliveryFee;

    // تجميع بيانات المستلم والموقع داخل حقل الدفع
    const enrichedPaymentDetails = {
      ...(validatedData.paymentDetails || {}),
      accountTitle: selectedAccountTitle,
      customerName: validatedData.customerName,
      locationLink: validatedData.locationLink,
    };

    // M8: تجميع الكميات لنفس المنتج ⇒ تحديث مخزون واحد لكل منتج،
    // ومهلة تتناسب مع حجم السلة بسقف آمن 60 ثانية.
    const stockQuantities = new Map<string, number>();
    for (const item of orderItems) {
      stockQuantities.set(
        item.productId,
        (stockQuantities.get(item.productId) ?? 0) + item.quantity,
      );
    }
    const stockUpdates = [...stockQuantities.entries()].map(
      ([productId, quantity]) => ({ productId, quantity }),
    );
    // سلة كبيرة جداً تحتاج سقفاً أعلى كي لا تنتهي المهلة قبل خصم كل الكميات.
    const timeoutCeiling = stockUpdates.length > 40 ? 120_000 : 60_000;
    const transactionTimeout = Math.min(
      timeoutCeiling,
      Math.max(20_000, stockUpdates.length * 1_500),
    );
    if (stockUpdates.length > 10) {
      console.warn(
        `[ORDER] large basket: items=${orderItems.length} updates=${stockUpdates.length} timeout=${transactionTimeout}`,
      );
    }

    // Create order with transaction
    const order = await db.$transaction(
      async (tx) => {
        // Create order
        const newOrder = await tx.order.create({
          data: {
            customerId: customerId,
            totalAmount: totalAmount,
            notes: validatedData.notes,
            address: validatedData.address,
            phone: validatedData.phone,
            governorate: orderGovernorate,
            governorateId: selectedGovernorateId,
            deliveryFee,
            paymentMethod: validatedData.paymentMethod || null,
            paymentAccountId: validatedData.paymentAccountId || null,
            paymentDetails: encryptData(JSON.stringify(enrichedPaymentDetails)),
            idempotencyKey: idempotencyKey || null,
            items: {
              create: orderItems,
            },
          },
          include: ORDER_ITEMS_INCLUDE,
        });

        // Update product stock — conditional decrement prevents oversell.
        // If another request already took the last unit, count === 0 and the
        // whole transaction is rolled back (no order without stock).
        for (const update of stockUpdates) {
          const updated = await tx.product.updateMany({
            where: {
              id: update.productId,
              stock: { gte: update.quantity },
            },
            data: {
              stock: { decrement: update.quantity },
            },
          });
          if (updated.count !== 1) {
            throw new OutOfStockError(update.productId);
          }
        }

        return newOrder;
      },
      {
        maxWait: 5000,
        timeout: transactionTimeout,
      },
    );

    // Log security event
    console.log(
      `[ORDER] Created: ${order.id} by customer: ${customerId} - Total: ${totalAmount}`,
    );

    // الإشعارات والبريد والبث تعمل في الخلفية — لا تؤخر رد العميل.
    void dispatchOrderNotifications({
      orderId: order.id,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone || "—",
      itemsCount: validatedData.items.length,
      totalAmount,
      paymentMethod: validatedData.paymentMethod ?? null,
    }).catch(() => console.error("[ORDER-NOTIFY] تعذر تنفيذ الإشعارات الخلفية"));

    return NextResponse.json({
      success: true,
      order,
      message: "تم إنشاء الطلب بنجاح",
    });
  } catch (error) {
    // طلبان متزامنان بنفس المفتاح: واحد فقط ينجح والآخر يُعاد له الطلب المحفوظ.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002" &&
      idempotencyKey &&
      customerId
    ) {
      const existing = await findExistingOrder(customerId, idempotencyKey);
      if (existing) return alreadyOrdered(existing);
    }
    if (error instanceof OutOfStockError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues?.[0]?.message || "خطأ في البيانات المرسلة" },
        { status: 400 },
      );
    }
    console.error("Create order error:", error);
    return NextResponse.json(
      { error: "تعذر الاتصال بقاعدة البيانات حالياً، يرجى المحاولة مرة أخرى" },
      { status: 500 },
    );
  }
}

// Update order status & Claiming Logic with Advanced Notifications
// Update order status & Claiming Logic with Advanced Notifications + Accounting Sync
export async function PUT(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    const confirmedBy = authUser?.id;

    const rawBody = await request.json().catch(() => null);
    const body =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : null;
    if (!body) {
      return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });
    }

    // رفض الإثبات إجراء مستقل: يُسمح بثلاثة حقول فقط، وأي حقل إضافي يُرفض.
    const isRejectPaymentRequest = body.paymentStatus === "REJECTED";
    const permGuard = await requirePermission(
      request,
      isRejectPaymentRequest ? "orders.rejectPayment" : "manageOrders",
    );
    if (!permGuard.ok) return permGuard.response;
    if (isRejectPaymentRequest) {
      const allowed = new Set(["orderId", "paymentStatus", "rejectionReason"]);
      if (Object.keys(body).some((key) => !allowed.has(key))) {
        return NextResponse.json(
          { error: "حقول غير مسموح بها في طلب رفض الإثبات" },
          { status: 400 },
        );
      }
    }

    const parsedBody = updateOrderSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.issues[0]?.message || "بيانات الطلب غير صالحة" },
        { status: 400 },
      );
    }
    const validatedData = parsedBody.data;

    // جلب الطلب الحالي للتحقق من الملكية والدفع
    const existingOrder = await db.order.findUnique({
      where: { id: validatedData.orderId },
      select: {
        paymentStatus: true,
        customerId: true,
        agentId: true,
        assignedToAgentById: true,
        preparedAt: true,
        status: true,
        paymentMethod: true,
        paymentDetails: true,
      },
    });

    if (!existingOrder) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    // AUD-1A-02: فصل أدوار صريح — الإدارة أو المندوبات فقط.
    const isAdmin = authUser.role === "ADMIN";
    const isAgent = authUser.role === "AGENT";

    if (!isAdmin && !isAgent) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    // المندوبة لا تعدّل طلب مندوبة أخرى.
    if (
      isAgent &&
      existingOrder.agentId &&
      existingOrder.agentId !== authUser.id
    ) {
      return NextResponse.json(
        { error: "غير مسموح لك بتعديل هذا الطلب" },
        { status: 403 },
      );
    }

    // الطلب غير المسند: السبيل الوحيد للمندوبة هو استلامه (PENDING → PROCESSING).
    const isClaimAttempt =
      isAgent &&
      existingOrder.agentId === null &&
      validatedData.status === "PROCESSING";

    if (isAgent && existingOrder.agentId === null && !isClaimAttempt) {
      return NextResponse.json(
        { error: "غير مسموح لك بتعديل هذا الطلب" },
        { status: 403 },
      );
    }

    // طلب مُسند لمساعد محدد: لا يستطيع مساعد آخر استلامه.
    if (
      isClaimAttempt &&
      existingOrder.assignedToAgentById &&
      existingOrder.assignedToAgentById !== authUser.id
    ) {
      return NextResponse.json(
        { error: "هذا الطلب مُسند لمساعد آخر" },
        { status: 403 },
      );
    }

    // AUD-1A-19: تغيير حالة الدفع (وما يترتب عليه من مبيعات التاجر) حق للإدارة وحدها.
    // المندوبة لا تستطيع إرسال الحقل إطلاقاً؛ رفض صريح قبل أي عملية تحديث.
    if (!isAdmin && validatedData.paymentStatus !== undefined) {
      return NextResponse.json(
        { error: "غير مسموح لك بتغيير حالة الدفع" },
        { status: 403 },
      );
    }

    // إجراء مستقل: رفض إثبات الدفع (PENDING → REJECTED) — ADMIN فقط.
    const isRejectPayment =
      isAdmin && validatedData.paymentStatus === "REJECTED";

    let encryptedRejectionDetails: string | null = null;
    if (isRejectPayment) {
      if (!validatedData.rejectionReason) {
        return NextResponse.json({ error: "سبب الرفض مطلوب" }, { status: 400 });
      }
      if (
        existingOrder.status === "CANCELLED" ||
        existingOrder.status === "COMPLETED"
      ) {
        return NextResponse.json(
          { error: "لا يمكن رفض إثبات الدفع لهذا الطلب" },
          { status: 409 },
        );
      }
      if (existingOrder.paymentStatus !== "PENDING") {
        return NextResponse.json(
          { error: "يمكن رفض الإثبات فقط عندما تكون حالة الدفع قيد الانتظار" },
          { status: 409 },
        );
      }
      if (!existingOrder.paymentDetails) {
        return NextResponse.json(
          { error: "لا توجد بيانات دفع لرفضها" },
          { status: 422 },
        );
      }
      try {
        const previous: unknown = JSON.parse(
          decryptData(existingOrder.paymentDetails),
        );
        if (!previous || typeof previous !== "object" || Array.isArray(previous)) {
          throw new Error("invalid payment details");
        }
        // لا كائن بديل عند الفشل: أي خطأ يعني إيقافاً بلا كتابة.
        encryptedRejectionDetails = encryptData(
          JSON.stringify({
            ...(previous as Record<string, unknown>),
            rejectionReason: validatedData.rejectionReason,
            rejectedAt: new Date().toISOString(),
          }),
        );
      } catch {
        return NextResponse.json(
          { error: "تعذر قراءة بيانات الدفع لهذا الطلب" },
          { status: 422 },
        );
      }
    }

    const updateData: any = {};
    if (validatedData.status) updateData.status = validatedData.status;

    // agentId لا يُقبل من المندوبة إطلاقاً؛ يُعيَّن من الجلسة في مسار الاستلام الذرّي.
    if (isAdmin && validatedData.agentId) {
      updateData.agentId = validatedData.agentId;
    }

    // paymentDetails تُعدَّل عبر PATCH /api/orders/payment-proof لصاحبة الطلب فقط.
    // الإدارة تحتفظ بالقدرة الحالية، والمندوبة لا تستطيع تعديلها.
    if (isAdmin && validatedData.paymentDetails) {
      updateData.paymentDetails = encryptData(
        JSON.stringify(validatedData.paymentDetails),
      );
    }
    // الرفض يُكتب في مسار CAS مستقل؛ لا تُكتب حالة الدفع هنا مرتين.
    if (isAdmin && validatedData.paymentStatus && !isRejectPayment) {
      updateData.paymentStatus = validatedData.paymentStatus;
    }

    // AUD-1A-20K: لا يوجد تأكيد مباشر من REJECTED. يجب إعادة الإثبات أولاً
    // عبر PATCH /api/orders/payment-proof لصاحب الطلب، ثم PENDING → CONFIRMED.
    if (
      isAdmin &&
      validatedData.paymentStatus === "CONFIRMED" &&
      existingOrder.paymentStatus === "REJECTED"
    ) {
      return NextResponse.json(
        { error: "يجب إعادة إثبات الدفع قبل تأكيده من جديد" },
        { status: 409 },
      );
    }

    // الأثر المالي يُشتق من القيمة التي ستُكتب فعلاً (تحت إشراف ADMIN فقط).
    // الحماية النهائية هي CAS على مستوى DB داخل المعاملة، لا هذه القراءة وحدها.
    const requestedPaymentStatus = updateData.paymentStatus as string | undefined;
    const isConfirmAttempt =
      isAdmin &&
      requestedPaymentStatus === "CONFIRMED" &&
      existingOrder.paymentStatus === "PENDING";
    let isRejecting =
      requestedPaymentStatus === "REJECTED" &&
      existingOrder.paymentStatus === "PENDING";

    // «الدفع عند التسليم» لا يُحتسب قبل وصول الطلب فعلياً.
    const isCodDelivery =
      updateData.status === "DELIVERED" &&
      existingOrder.paymentMethod === "cod" &&
      existingOrder.paymentStatus !== "CONFIRMED" &&
      existingOrder.paymentStatus !== "REJECTED";

    if (
      isConfirmAttempt &&
      existingOrder.paymentMethod === "cod" &&
      existingOrder.status !== "DELIVERED"
    ) {
      return NextResponse.json(
        { error: "طلبات الدفع عند التسليم تُحتسب بعد التسليم فقط" },
        { status: 409 },
      );
    }

    const orderInclude = {
      customer: true,
      agent: true,
      items: {
        include: {
          product: {
            include: {
              merchant: { include: { user: true } },
              agent: true,
            },
          },
        },
      },
    } as const;

    // تنفيذ التحديث داخل transaction لتسجيل الحركات المالية
    const order = await db.$transaction(async (tx) => {
      // 1. تحديث الطلب
      // AUD-1A-02: استلام ذرّي — لا يمكن لمندوبتين استلام الطلب نفسه.
      if (isClaimAttempt) {
        const claim = await tx.order.updateMany({
          where: {
            id: validatedData.orderId,
            agentId: null,
            status: "PENDING",
          },
          data: {
            agentId: authUser.id,
            status: "PROCESSING",
            preparedById: authUser.id,
            preparedAt: new Date(),
          },
        });

        if (claim.count === 0) {
          throw new OrderScopeError("تم استلام الطلب من مساعد آخر", 409);
        }
      }

      // رفض الإثبات: تحديث ذرّي مشروط (CAS) — لا لمس لأي حقل آخر.
      let updated;
      let confirmationApplied = false;

      if (isRejectPayment && encryptedRejectionDetails) {
        const claimed = await tx.order.updateMany({
          where: {
            id: validatedData.orderId,
            customerId: existingOrder.customerId,
            status: existingOrder.status,
            paymentDetails: existingOrder.paymentDetails,
            paymentStatus: "PENDING",
          },
          data: {
            paymentStatus: "REJECTED",
            paymentDetails: encryptedRejectionDetails,
          },
        });
        if (claimed.count !== 1) {
          throw new OrderScopeError("تعارض في تحديث حالة الدفع", 409);
        }
        isRejecting = true;
        const found = await tx.order.findUnique({
          where: { id: validatedData.orderId },
          include: orderInclude,
        });
        if (!found) throw new OrderScopeError("الطلب غير موجود", 404);
        updated = found;
      } else if (isConfirmAttempt) {
        // AUD-1A-20K: CAS على مستوى DB — معاملة واحدة فقط تنجح في الانتقال
        // PENDING → CONFIRMED، حتى لو قرأت معاملتان الحالة القديمة معاً.
        const claimed = await tx.order.updateMany({
          where: {
            id: validatedData.orderId,
            paymentStatus: "PENDING",
          },
          data: {
            ...updateData,
            paymentStatus: "CONFIRMED",
            paymentConfirmedBy: confirmedBy,
            paymentConfirmedAt: new Date(),
          },
        });
        if (claimed.count !== 1) {
          throw new OrderScopeError("تعارض في تأكيد الدفع", 409);
        }
        confirmationApplied = true;
        const found = await tx.order.findUnique({
          where: { id: validatedData.orderId },
          include: orderInclude,
        });
        if (!found) throw new OrderScopeError("الطلب غير موجود", 404);
        updated = found;

        // السجل المالي — داخل المعاملة، ونسبة العمولة وقت التأكيد.
        await recordPaymentAccounting(tx, updated, confirmedBy ?? null);
      } else {
        updated = await tx.order.update({
          where: { id: validatedData.orderId },
          data: {
            ...updateData,
            ...(isCodDelivery
              ? {
                  paymentStatus: "CONFIRMED",
                  paymentConfirmedBy: confirmedBy,
                  paymentConfirmedAt: new Date(),
                }
              : {}),
            ...(isRejecting
              ? {
                  paymentConfirmedBy: confirmedBy,
                  paymentConfirmedAt: new Date(),
                }
              : {}),
          },
          include: orderInclude,
        });
        if (isCodDelivery) {
          confirmationApplied = true;
          await recordPaymentAccounting(tx, updated, confirmedBy ?? null);
        }
      }

      if (confirmationApplied) {
        await sendNotificationToUser({
          userId: updated.customerId,
          type: "PAYMENT_CONFIRMED",
          title: "تم تأكيد الدفع ✅",
          message: `تم تأكيد استلام دفعتك للطلب #${updated.id.slice(-8)}. جاري تجهيز طلبك.`,
          data: { orderId: updated.id },
        });
      }

      if (isRejecting) {
        await sendNotificationToUser({
          userId: updated.customerId,
          type: "PAYMENT_REJECTED",
          title: "تنبيه بخصوص الدفع ⚠️",
          message: `عذراً، تم رفض إثبات الدفع للطلب #${updated.id.slice(-8)}.${validatedData.rejectionReason ? `\nالسبب: ${validatedData.rejectionReason}` : ""} يرجى إرسال إثبات صحيح من لوحة طلباتك.`,
          data: { orderId: updated.id, rejectionReason: validatedData.rejectionReason ?? null },
        });
      }

      return updated;
    });

    const orderCode = order.id.slice(-8);
    const orderDetails = `📦 طلب #${orderCode}\n💰 المبلغ: ${order.totalAmount} ر.ي\n📍 العنوان: ${order.governorate} - ${order.address}\n📞 هاتف: ${order.phone}`;
    const statusAr =
      {
        PENDING: "قيد الانتظار",
        PROCESSING: "قيد التجهيز",
        SHIPPED: "تم الشحن",
        DELIVERED: "تم التسليم",
        COMPLETED: "منجز",
        CANCELLED: "ملغي",
      }[order.status] || order.status;

    // --- 1. إشعار للإدارة (تفصيلي جداً) ---
    await sendNotificationToAdmins({
      type: "ORDER_CLAIMED",
      title: "تحديث حالة طلبية 📢",
      message: `قام المساعد [${order.agent?.name || "الإدارة"}] بتغيير حالة الطلبية #${orderCode} إلى (${statusAr}).\n${orderDetails}`,
      data: { orderId: order.id },
    });

    // --- 2. إشعارات لأصحاب المنتجات (تجار أو مناديب) ---
    // AUD-1A-20C: إشعار المالك مقتصر على كود الطلب والحالة واسم منتجه فقط.
    // لا اسم عميل/هاتف/عنوان/ملاحظات/بيانات دفع ولا إجمالي الطلب ولا بنود تاجر آخر.
    const ownersNotified = new Set();

    for (const item of order.items) {
      const product = item.product;
      const owner = product.merchant?.user || product.agent;

      if (owner && !ownersNotified.has(owner.id)) {
        await sendNotificationToUser({
          userId: owner.id,
          type: "ORDER_CLAIMED",
          title: "تحديث على منتجاتك 🔔",
          message: `تحديث على منتجك #${orderCode}.\nالحالة: ${statusAr}\nالمنتج: ${product.nameAr}`,
          data: { orderId: order.id },
        });
        ownersNotified.add(owner.id);
      }
    }

    // --- 3. إشعار للعميل (الشفافية والدردشة) ---
    if (validatedData.status === "PROCESSING") {
      const claimerName = order.agent?.name || "الإدارة";
      await sendNotificationToUser({
        userId: order.customerId,
        type: "ORDER_CONFIRMED",
        title: "بدأ تجهيز طلبك 🚀",
        message: `المساعد [${claimerName}] استلم طلبك #${orderCode} وهو الآن قيد التجهيز.\nيمكنك التواصل معه مباشرة عبر الدردشة للاستفسار.`,
        data: { orderId: order.id, agentId: order.agentId },
      });
    } else if (validatedData.status) {
      const messages: any = {
        SHIPPED: "طلبك في الطريق إليك الآن! 🚚",
        DELIVERED: "تم تسليم الطلب بنجاح. نتمنى أن ينال إعجابك! ✅",
        CANCELLED: "عذراً، تم إلغاء طلبك. يرجى مراجعة الإدارة. ⚠️",
      };
      if (messages[validatedData.status]) {
        await sendNotificationToUser({
          userId: order.customerId,
          type: "ORDER_NEW",
          title: "تحديث حالة الطلب",
          message: `${messages[validatedData.status]}\nكود الطلب: #${orderCode}`,
          data: { orderId: order.id },
        });
      }
    }

    return NextResponse.json({
      success: true,
      order,
      message: "تم تحديث الطلب وإرسال الإشعارات",
    });
  } catch (error) {
    // AUD-1A-02: تعارض الاستلام المتزامن يُعاد كـ 409 بدل 500.
    if (error instanceof OrderScopeError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    console.error("Update order error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث الطلب" },
      { status: 500 },
    );
  }
}
