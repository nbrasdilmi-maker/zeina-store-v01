import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/session
 * الهوية الحالية من جلسة الكوكي (HttpOnly) — مصدر الحقيقة للواجهة.
 * لا يعيد أي توكن، فقط بيانات المستخدم العامة.
 */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json(
    {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: "",
        role: user.role,
        isVerified: user.isVerified,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
