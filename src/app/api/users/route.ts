import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { z } from "zod";
import { verifyAuth } from "@/lib/auth";
import { requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh, revokeAllUserSessions } from "@/lib/session";
import {
  broadcastUserUpdate,
  REALTIME_EVENTS,
  triggerRealtime,
} from "@/lib/realtime-server";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  userId: z.string(),
  name: z.string().min(2).optional(),
  phone: z.string().min(6).optional(),
  address: z.string().max(200).optional(),
  isActive: z.boolean().optional(),
  role: z.enum(["ADMIN", "AGENT", "MERCHANT", "CUSTOMER", "DELIVERY_AGENT"]).optional(),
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

    const perm = await requirePermission(request, 'viewUsers');
    if (!perm.ok) return perm.response;

    const { searchParams } = new URL(request.url);
    const VALID_ROLES = ["ADMIN", "AGENT", "MERCHANT", "CUSTOMER", "DELIVERY_AGENT"];
    const roleParam = searchParams.get("role");
    const role = roleParam && VALID_ROLES.includes(roleParam) ? roleParam : null;
    const q = searchParams.get("q")?.trim() || "";
    const status = searchParams.get("status");
    const governorate = searchParams.get("governorate")?.trim() || "";
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20));

    const where: Prisma.UserWhereInput = {
      role: role ? (role as Prisma.UserWhereInput["role"]) : { not: "GUEST" },
    };

    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ];
    }
    if (status === "active") where.isActive = true;
    if (status === "inactive") where.isActive = false;
    if (governorate) {
      where.address = { contains: governorate, mode: "insensitive" };
    }
    if (dateFrom || dateTo) {
      where.createdAt = {
        ...(dateFrom && !Number.isNaN(Date.parse(dateFrom))
          ? { gte: new Date(dateFrom) }
          : {}),
        ...(dateTo && !Number.isNaN(Date.parse(dateTo))
          ? { lte: new Date(dateTo) }
          : {}),
      };
    }

    const select = {
      id: true,
      name: true,
      email: true,
      phone: true,
      address: true,
      role: true,
      isVerified: true,
      isActive: true,
      createdAt: true,
      _count: { select: { products: true, orders: true } },
    } satisfies Prisma.UserSelect;

    const [users, total] = await Promise.all([
      db.user.findMany({
        where,
        select,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.user.count({ where }),
    ]);

    return NextResponse.json({
      users,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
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
      const guard = await requirePermission(request, 'manageUsers');
      if (!guard.ok) return guard.response;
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

    const auditAction =
      data.role !== undefined
        ? AUDIT_ACTIONS.ROLE_CHANGED
        : data.isActive !== undefined
          ? AUDIT_ACTIONS.STATUS_CHANGED
          : AUDIT_ACTIONS.USER_UPDATED;

    await Promise.allSettled([
      broadcastUserUpdate({
        userId: updatedUser.id,
        action: data.role !== undefined ? "role_changed" : data.isActive !== undefined ? "status_changed" : "updated",
      }),
      ...(data.role !== undefined
        ? [
            triggerRealtime("role:ADMIN", REALTIME_EVENTS.ROLE_CHANGED, {
              userId: updatedUser.id,
            }),
          ]
        : []),
    ]);
    await logAudit({
      actorId: user.id,
      actorName: user.name,
      action: auditAction,
      targetType: "User",
      targetId: updatedUser.id,
      metadata: {
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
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
