// ==========================================================
//  زينة ستور — تشخيص صحة مفصّل للأدمن فقط
//  محمي بجلسة الأدمن (requireAdmin) — لا كلمة سر جديدة.
//  يعرض مستويات عامة فقط: لا مسارات، لا إصدارات، لا أسرار،
//  ولا رسائل خطأ حقيقية، ولا قيم من متغيرات البيئة.
// ==========================================================
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-api";
import { checkDatabase, checkDisk, checkRedis } from "@/lib/health-checks";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(request);
  if (!guard.ok) return guard.response;

  const [database, redis, disk] = await Promise.all([
    checkDatabase(),
    checkRedis(),
    checkDisk(),
  ]);

  return NextResponse.json(
    {
      status: database === "up" ? "ok" : "degraded",
      database,
      redis,
      disk,
      checkedAt: new Date().toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
