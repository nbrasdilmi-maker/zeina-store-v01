import { verifyAuth } from "@/lib/auth";
import { currentSessionId, revokeSession } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";

/** POST /api/auth/logout — إلغاء الجلسة الحالية فقط. */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const sid = currentSessionId(request);
  if (!sid) {
    return NextResponse.json({ error: "جلسة غير محددة" }, { status: 400 });
  }

  await revokeSession(sid, "USER_LOGOUT", user.id);

  const response = NextResponse.json({ success: true, message: "تم تسجيل الخروج" });
  response.cookies.set("token", "", { path: "/", maxAge: 0 });
  response.cookies.set("access_token", "", { path: "/", maxAge: 0 });
  response.cookies.set("refresh_token", "", { path: "/", maxAge: 0 });
  return response;
}
