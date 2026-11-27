import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";
import { getUserEffectivePermissions } from "@/lib/effective-permissions";

export const dynamic = "force-dynamic";

/** الصلاحيات الفعلية للمستخدم الحالي — نفس مصدر الخادم. */
export async function GET(req: NextRequest) {
  const user = await verifyAuth(req);
  if (!user) {
    return NextResponse.json({ error: "غير مصرح بالوصول" }, { status: 401 });
  }

  const permissions = await getUserEffectivePermissions(user.id, user.role);
  return NextResponse.json({ permissions });
}
