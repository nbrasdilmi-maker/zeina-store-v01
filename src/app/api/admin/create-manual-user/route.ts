import { NextResponse } from "next/server";
import { db as prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { hashPassword } from "@/lib/auth";
import { requirePermission } from "@/lib/admin-api";
import { revalidatePath } from "next/cache";
import { MERCHANT_FREEZE_MESSAGE, MERCHANT_ROLE_FROZEN } from "@/lib/role-freeze";
import { broadcastUserUpdate } from "@/lib/realtime-server";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { checkPasswordStrength } from "@/lib/security";
export async function POST(req: Request) {
  try {
    // 1. التحقق من صلاحية إنشاء الحسابات
    const guard = await requirePermission(req, "createUsers");
    if (!guard.ok) return guard.response;
    const currentUser = guard.user;

    const body = await req.json();
    const {
      fullName,
      email,
      phone,
      password,
      role,
      storeName,
      storeType,
      address,
    } = body;

    if (MERCHANT_ROLE_FROZEN && role === "MERCHANT") {
      return NextResponse.json(
        { success: false, error: MERCHANT_FREEZE_MESSAGE },
        { status: 403 },
      );
    }

    const ALLOWED_ROLES = ["ADMIN", "AGENT", "CUSTOMER", "MERCHANT", "DELIVERY_AGENT"];
    const finalRole = role || "CUSTOMER";
    if (!ALLOWED_ROLES.includes(finalRole)) {
      return NextResponse.json(
        { success: false, error: "نوع الحساب غير صالح" },
        { status: 400 },
      );
    }

    // 2. التأكد من عدم وجود المستخدم مسبقاً
    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
    });

    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "البريد أو الهاتف مستخدم مسبقاً" },
        { status: 400 },
      );
    }

    // SEC-STAGE6: قوة كلمة المرور موحّدة (12+ مع تعقيد) عند إنشاء الحسابات يدوياً.
    const passwordStr = String(password || "").trim();
    const strength = checkPasswordStrength(passwordStr);
    if (!strength.isValid) {
      return NextResponse.json(
        { success: false, error: "كلمة المرور ضعيفة" },
        { status: 400 },
      );
    }

    // 2. تشفير كلمة المرور باستخدام دالة التشفير الأصلية للمتجر
    const hashedPassword = await hashPassword(passwordStr);

    // 4. إنشاء المستخدم في قاعدة البيانات
    const user = await prisma.user.create({
      data: {
        name: fullName,
        email,
        phone,
        password: hashedPassword,
        role: finalRole,
        address: address || null,
        isVerified: true, // تفعيل تلقائي للأدمن
        isActive: true, // نشط فوراً
        // إذا كان تاجر، ننشئ له ملف التاجر فوراً
        ...(finalRole === "MERCHANT"
          ? {
              merchant: {
                create: {
                  storeName,
                  storeType: storeType || "عام",
                  fullName,
                  phone,
                  email,
                  address: address || "غير محدد",
                  isApproved: true, // موافقة فورية
                  identityCardImage: "manual-admin-creation",
                  isActive: true,
                },
              },
            }
          : {}),
      },
    });

    // مسح الكاش وتحديث صفحة سجل المستخدمين فوراً
    revalidatePath("/admin/users"); // 👈 ملاحظة: إذا كان رابط صفحة المستخدمين في لوحة الإدارة مختلف، غير كلمة /admin/users إلى الرابط الصحيح عندك
    await broadcastUserUpdate({ userId: user.id, action: "created" });
    await logAudit({
      actorId: currentUser.id,
      actorName: currentUser.name,
      action: AUDIT_ACTIONS.USER_CREATED,
      targetType: "User",
      targetId: user.id,
      metadata: { role: finalRole, email: user.email },
    });

    return NextResponse.json({ success: true, userId: user.id });
  } catch (error: any) {
    console.error("CREATE_USER_ERROR:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ في السيرفر" },
      { status: 500 },
    );
  }
}
