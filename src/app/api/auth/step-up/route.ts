import { verifyAuth } from "@/lib/auth";
import { checkRateLimit, verifyPassword, logSecurityEvent } from "@/lib/security";
import { currentSessionId, markStepUp } from "@/lib/session";
import { getTrustedClientIp } from "@/lib/client-ip";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({ password: z.string().min(1) });

/** POST /api/auth/step-up — إعادة تحقق بكلمة المرور قبل العمليات الحساسة. */
export async function POST(request: NextRequest) {
  const ip = getTrustedClientIp(request);
  const limit = await checkRateLimit(`step_up:${ip}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز حد المحاولات" }, { status: 429 });
  }

  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const sid = currentSessionId(request);
  if (!sid) return NextResponse.json({ error: "جلسة غير محددة" }, { status: 400 });

  try {
    const body = await request.json();
    const { password } = schema.parse(body);
    const full = await db.user.findUnique({
      where: { id: user.id },
      select: { password: true },
    });
    if (!full || !(await verifyPassword(password, full.password))) {
      logSecurityEvent({ action: "STEP_UP_FAILED", userId: user.id, ip, status: "FAILURE" });
      return NextResponse.json({ error: "كلمة المرور غير صحيحة" }, { status: 401 });
    }

    await markStepUp(sid);
    logSecurityEvent({ action: "STEP_UP_SUCCESS", userId: user.id, ip, status: "SUCCESS" });
    return NextResponse.json({ success: true, expiresInSeconds: 300 });
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }
}
