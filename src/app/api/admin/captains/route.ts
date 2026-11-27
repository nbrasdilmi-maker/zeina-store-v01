import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

/** قائمة الكباتن النشطين لاختيارهم عند تحويل الطلبات. */
export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, "viewCaptains");
  if (!guard.ok) return guard.response;

  const captains = await db.user.findMany({
    where: { role: "DELIVERY_AGENT", isActive: true },
    select: { id: true, name: true, phone: true, email: true, isActive: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ captains });
}
