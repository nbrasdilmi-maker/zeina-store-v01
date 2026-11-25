import { verifyAuth } from "@/lib/auth";
import { revokeAllUserSessions } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";

/** POST /api/auth/logout-all — إلغاء كل جلسات المستخدم على كل الأجهزة. */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const revoked = await revokeAllUserSessions(user.id, "LOGOUT_ALL");

  const response = NextResponse.json({
    success: true,
    revokedCount: revoked,
    message: `تم إلغاء ${revoked} جلسة`,
  });
  response.cookies.set("token", "", { path: "/", maxAge: 0 });
  response.cookies.set("access_token", "", { path: "/", maxAge: 0 });
  response.cookies.set("refresh_token", "", { path: "/", maxAge: 0 });
  return response;
}
