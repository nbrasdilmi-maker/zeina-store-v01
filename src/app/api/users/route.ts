import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";
import { verifyAuth } from "@/lib/auth";
import { currentSessionId, isStepUpFresh, revokeAllUserSessions } from "@/lib/session";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  userId: z.string(),
  name: z.string().min(2).optional(),
  phone: z.string().min(6).optional(),
  address: z.string().max(200).optional(),
  isActive: z.boolean().optional(),
  role: z.enum(["ADMIN", "AGENT", "MERCHANT", "CUSTOMER"]).optional(),
});

/**
 * Get all users - PROTECTED (Admin only)
 */
export async function GET(request: NextRequest) {
  try {
    // SEC-013: الدور الحالي يُقرأ من قاعدة البيانات عبر verifyAuth، لا من JWT.
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: 'غير مصرح بالوصول' },
        { status: 401 }
      );
    }

    if (user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'هذه الميزة متاحة للمسؤول فقط' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const role = searchParams.get("role");

    // غيرنا النوع إلى any عشان يقبل الفلتر المتقدم
    const where: any = {};
    
    if (role) {
      where.role = role;
    } else {
      // --- إضافة سحرية: إذا الإدارة طلبت كل المستخدمين، نستثني الزوار (GUEST) ---
      where.role = { not: "GUEST" };
    }

    const users = await db.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        role: true,
        isVerified: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            products: true,
            orders: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({ users });
  } catch (error) {
    console.error("Get users error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب المستخدمين" },
      { status: 500 }
    );
  }
}

/**
 * Update user - PROTECTED
 * Admin can update any user
 * Users can only update their own profile (name, phone, address)
 */
export async function PUT(request: NextRequest) {
  try {
    // SEC-013: هوية المستخدم ودوره يُقرآن من DB عبر verifyAuth.
    // SEC-029: المصادقة عبر كوكي HttpOnly — لا نطلب ترويسة Bearer (لم تعد موجودة في المتصفح).
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: 'رمز غير صالح' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validated = updateSchema.parse(body);
    const { userId, ...data } = validated;

    // Never allow one demo session to edit a user from another session.
    const targetUser = await db.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: 'غير مسموح لك بتعديل هذا المستخدم' },
        { status: 403 }
      );
    }

    // Check permissions
    const isAdmin = user.role === 'ADMIN';
    const isSelf = user.id === userId;

    if (!isAdmin && !isSelf) {
      return NextResponse.json(
        { error: 'يمكنك تعديل بياناتك فقط' },
        { status: 403 }
      );
    }

    // Non-admin users can only update name, phone, address
    if (!isAdmin) {
      delete data.isActive;
      delete data.role;
    }

    // SEC-028: تغيير الدور أو الحالة يُبطل كل جلسات المستخدم فوراً.
    const roleOrStatusChanged = data.role !== undefined || data.isActive !== undefined;
    if (roleOrStatusChanged) {
      // SEC-029: تغيير الصلاحيات عملية حساسة — تتطلب إعادة تحقق حديثة للمدير.
      if (isAdmin && !(await isStepUpFresh(currentSessionId(request)))) {
        return NextResponse.json(
          { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
          { status: 403 },
        );
      }
      await revokeAllUserSessions(userId, "ROLE_OR_STATUS_CHANGED");
    }

    const updatedUser = await db.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        role: true,
        isVerified: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message },
        { status: 400 }
      );
    }
    console.error("Update user error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث المستخدم" },
      { status: 500 }
    );
  }
}
