import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { requireMerchant } from "@/lib/merchant-auth";

export async function GET(req: NextRequest) {
  try {
    // 1. التحقق من الهوية
    const user = await verifyAuth(req);
    if (!user) {
      return NextResponse.json({ success: false, error: "غير مصرح" }, { status: 401 });
    }

    // ==================== فرع التاجر ====================
    // AUD-1A-20B: استجابة التاجر تُبنى في مسار مستقل تماماً،
    // بـ select صريح، وبلا أي بيانات عميل أو إجمالي طلب كامل.
    if (user.role === "MERCHANT") {
      // هوية التاجر من ملفه الموثّق فقط — لا merchantId من العميل ولا null.
      const auth = await requireMerchant(req);
      if (!auth.ok) return auth.response;

      const merchantId = auth.merchant.id;
      const merchantOrderFilter = {
        items: { some: { product: { merchantId } } },
      };

      const [
        totalProducts,
        totalOrders,
        pendingOrders,
        processingOrders,
        completedOrders,
        revenueItems,
        recentOrders,
      ] = await Promise.all([
        db.product.count({ where: { merchantId, isActive: true } }),
        db.order.count({ where: merchantOrderFilter }),
        db.order.count({ where: { ...merchantOrderFilter, status: "PENDING" } }),
        db.order.count({ where: { ...merchantOrderFilter, status: "PROCESSING" } }),
        db.order.count({
          where: {
            ...merchantOrderFilter,
            status: { in: ["DELIVERED", "COMPLETED"] },
          },
        }),
        // الإيراد = Σ (سعر البند وقت الطلب × الكمية) لبنود هذا التاجر فقط.
        // لا توزيع للشحن أو الخصومات أو الضرائب: لا قاعدة موثّقة في المشروع.
        db.orderItem.findMany({
          where: {
            product: { merchantId },
            order: { status: { in: ["DELIVERED", "COMPLETED"] } },
          },
          select: { price: true, quantity: true },
        }),
        // آخر 5 طلبات: حقول تشغيلية فقط + مجموع بنود التاجر.
        db.order.findMany({
          where: merchantOrderFilter,
          take: 5,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            createdAt: true,
            items: {
              where: { product: { merchantId } },
              select: { price: true, quantity: true },
            },
          },
        }),
      ]);

      const revenue = revenueItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      );

      return NextResponse.json({
        success: true,
        stats: {
          users: { total: 0, customers: 0, agents: 0, merchants: 0, captains: 0 },
          products: totalProducts,
          orders: {
            total: totalOrders,
            pending: pendingOrders,
            processing: processingOrders,
            completed: completedOrders,
          },
          revenue,
        },
        recentOrders: recentOrders.map((order) => ({
          id: order.id,
          status: order.status,
          createdAt: order.createdAt,
          merchantSubtotal: order.items.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0,
          ),
        })),
        recentUsers: [],
      });
    }

    // ==================== ADMIN / AGENT (بلا تغيير) ====================
    const isAdmin = user.role === "ADMIN";
    const isAgent = user.role === "AGENT";

    if (!isAdmin && !isAgent) {
      return NextResponse.json(
        { success: false, error: "ليس لديك صلاحية لعرض الإحصائيات" },
        { status: 403 },
      );
    }

    const userFilter: any = {};

    // أ. فلتر المنتجات: الأدمن يرى الكل، المندوب يرى منتجاته
    let productFilter: any = {};
    if (isAgent) productFilter = { agentId: user.id };

    // ب. فلتر الطلبات: الأدمن يرى الكل، المندوب يرى طلباته
    let orderFilter: any = {};
    if (isAgent) orderFilter = { agentId: user.id };

    // --- 2. جلب الإحصائيات بالتوازي (M6: groupBy بدل عدّادات متكررة) ---
    type RoleGroup = { role: string; _count: { _all: number } };
    const emptyRoles: RoleGroup[] = [];

    const [
      userGroups,
      orderGroups,
      totalProducts,
      totalRevenueAggr,
      recentOrders,
      recentUsers,
    ] = await Promise.all([
      // أ. مستخدمون: مجموعة واحدة حسب الدور بدل 5 عدّادات (للمندوب ⇒ 0)
      isAdmin
        ? db.user.groupBy({
            by: ["role"],
            where: userFilter,
            _count: { _all: true },
          })
        : Promise.resolve(emptyRoles),

      // ب. منتجات + ج. طلبات: مجموعة واحدة حسب الحالة بدل 4 عدّادات
      db.order.groupBy({
        by: ["status"],
        where: orderFilter,
        _count: { _all: true },
      }),

      db.product.count({ where: { ...productFilter, isActive: true } }),

      // د. الإيراد (المكتملة + المسلّمة)
      db.order.aggregate({
        _sum: { totalAmount: true },
        where: {
          ...orderFilter,
          status: { in: ["DELIVERED", "COMPLETED"] },
        },
      }),

      // هـ. آخر 5 طلبات بنفس الشكل الذي تتوقعه الواجهة
      db.order.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        where: orderFilter,
        include: {
          customer: { select: { name: true, email: true } },
        },
      }),

      // و. آخر 5 مستخدمين (للأدمن فقط)
      isAdmin
        ? db.user.findMany({
            take: 5,
            orderBy: { createdAt: "desc" },
            where: userFilter,
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const roleCount = (role: string) =>
      userGroups.find((g) => g.role === role)?._count._all ?? 0;
    const totalUsers = userGroups.reduce((sum, g) => sum + g._count._all, 0);
    const totalCustomers = roleCount("CUSTOMER");
    const totalAgents = roleCount("AGENT");
    const totalMerchants = roleCount("MERCHANT");
    const totalCaptains = roleCount("DELIVERY_AGENT");

    const statusCount = (status: string) =>
      orderGroups.find((g) => g.status === status)?._count._all ?? 0;
    const totalOrders = orderGroups.reduce((sum, g) => sum + g._count._all, 0);
    const pendingOrders = statusCount("PENDING");
    const processingOrders = statusCount("PROCESSING");
    const completedOrders = orderGroups
      .filter((g) => g.status === "DELIVERED" || g.status === "COMPLETED")
      .reduce((sum, g) => sum + g._count._all, 0);

    const totalRevenue = totalRevenueAggr?._sum?.totalAmount || 0;

    // 3. إرسال النتيجة النهائية بتنسيق منظم
    return NextResponse.json({
      success: true,
      stats: {
        users: {
          total: totalUsers,
          customers: totalCustomers,
          agents: totalAgents,
          merchants: totalMerchants,
          captains: totalCaptains,
        },
        products: totalProducts,
        orders: {
          total: totalOrders,
          pending: pendingOrders,
          processing: processingOrders,
          completed: completedOrders,
        },
        revenue: totalRevenue,
      },
      recentOrders,
      recentUsers,
    });
  } catch (error) {
    console.error("Get stats error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ أثناء جلب الإحصائيات" },
      { status: 500 }
    );
  }
}
