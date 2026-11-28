import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

/** قراءة سجل التدقيق — ADMIN فقط. */
export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, "audit.view");
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action")?.trim() || "";
  const actorId = searchParams.get("actorId")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20));

  const where: Prisma.AuditLogWhereInput = {};
  if (action) where.action = action;
  if (actorId) where.actorId = actorId;
  if (q) {
    where.OR = [
      { actorName: { contains: q, mode: "insensitive" } },
      { targetId: { contains: q, mode: "insensitive" } },
      { targetType: { contains: q, mode: "insensitive" } },
    ];
  }
  if (from || to) {
    where.createdAt = {
      ...(from && !Number.isNaN(Date.parse(from)) ? { gte: new Date(from) } : {}),
      ...(to && !Number.isNaN(Date.parse(to)) ? { lte: new Date(to) } : {}),
    };
  }

  const [entries, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.auditLog.count({ where }),
  ]);

  return NextResponse.json({
    entries,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  });
}

/** السجل append-only: لا تعديل ولا حذف حتى لـ ADMIN. */
async function forbidden() {
  return NextResponse.json(
    { error: "سجل التدقيق للقراءة فقط ولا يمكن تعديله أو حذفه" },
    { status: 403 },
  );
}

export async function POST() { return forbidden(); }
export async function PUT() { return forbidden(); }
export async function PATCH() { return forbidden(); }
export async function DELETE() { return forbidden(); }
