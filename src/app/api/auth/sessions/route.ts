import { verifyAuth } from "@/lib/auth";
import { listUserSessions } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";

/** GET /api/auth/sessions — قائمة أجهزة/جلسات المستخدم الحالية. */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const sessions = await listUserSessions(user.id);
  return NextResponse.json({ success: true, sessions });
}
