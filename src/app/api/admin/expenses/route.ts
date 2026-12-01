import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAnyPermission, requirePermission } from "@/lib/admin-api";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";

export const dynamic = "force-dynamic";

const CATEGORIES = [
  "SHIPPING",
  "MARKETING",
  "RENT",
  "SUPPLIES",
  "MAINTENANCE",
  "SALARY",
  "OTHER",
] as const;

const CATEGORY_LABEL: Record<(typeof CATEGORIES)[number], string> = {
  SHIPPING: "شحن وتوصيل",
  MARKETING: "تسويق وإعلان",
  RENT: "إيجار",
  SUPPLIES: "مستلزمات",
  MAINTENANCE: "صيانة وتشغيل",
  SALARY: "رواتب",
  OTHER: "أخرى",
};

const createSchema = z.object({
  title: z.string().trim().min(2).max(120),
  amount: z.number().finite().positive().max(1_000_000_000),
  category: z.enum(CATEGORIES),
  note: z.string().trim().max(300).optional().default(""),
  spentAt: z.string().datetime().optional(),
});

function validDay(value: string | null): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function GET(request: NextRequest) {
  const guard = await requireAnyPermission(request, [
    "viewReports",
    "manageExpenses",
  ]);
  if (!guard.ok) return guard.response;

  const params = request.nextUrl.searchParams;
  const from = validDay(params.get("from"));
  const toRaw = validDay(params.get("to"));
  const to = toRaw ? new Date(toRaw.getTime() + 86_400_000 - 1) : undefined;
  const category = params.get("category");
  const query = (params.get("q") || "").trim().slice(0, 120);
  const take = Math.min(200, Math.max(1, Number(params.get("take")) || 100));

  const expenses = await db.expense.findMany({
    where: {
      ...(from || to
        ? { spentAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
        : {}),
      ...(category && (CATEGORIES as readonly string[]).includes(category)
        ? { category: category as (typeof CATEGORIES)[number] }
        : {}),
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" as const } },
              { note: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
    take,
    select: {
      id: true,
      title: true,
      amount: true,
      category: true,
      note: true,
      spentAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ expenses }, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: NextRequest) {
  const guard = await requirePermission(request, "manageExpenses");
  if (!guard.ok) return guard.response;

  const limit = await checkRateLimit(`expense_write_${guard.user.id}`, 30, 60000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "EXPENSE_STEP_UP_REQUIRED",
      userId: guard.user.id,
      status: "BLOCKED",
    });
    return NextResponse.json(
      { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
      { status: 403 },
    );
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات المصروف غير صالحة" },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const expense = await db.expense.create({
    data: {
      title: body.title,
      amount: body.amount,
      category: body.category,
      note: body.note || null,
      spentAt: body.spentAt ? new Date(body.spentAt) : new Date(),
      createdById: guard.user.id,
    },
  });

  await logAudit({
    actorId: guard.user.id,
    actorName: guard.user.name,
    action: AUDIT_ACTIONS.EXPENSE_CREATED,
    targetType: "Expense",
    targetId: expense.id,
    metadata: { category: CATEGORY_LABEL[expense.category], amount: expense.amount },
  });

  return NextResponse.json({ expense }, { status: 201 });
}
