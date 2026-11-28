import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { checkRateLimit, logSecurityEvent, verifyPassword } from "@/lib/security";
import { currentSessionId, isStepUpFresh } from "@/lib/session";
import { AUDIT_ACTIONS, logAudit } from "@/lib/audit-log";
import { broadcastUserUpdate } from "@/lib/realtime-server";

export const dynamic = "force-dynamic";

const schema = z.object({
  currentPassword: z.string().min(1),
  newEmail: z.string().trim().email().max(120),
});

/** تغيير إيميل الأدمن الحالي بكلمة المرور + إعادة تحقق حديثة. */
export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = await checkRateLimit(`admin_change_email_${ip}`, 5, 300000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "تم تجاوز عدد المحاولات المسموحة" }, { status: 429 });
  }

  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "هذه العملية مخصصة للإدارة فقط" }, { status: 403 });
  }

  if (!(await isStepUpFresh(currentSessionId(request)))) {
    logSecurityEvent({
      action: "ADMIN_EMAIL_STEP_UP_REQUIRED",
      userId: user.id,
      status: "BLOCKED",
    });
    return NextResponse.json(
      { error: "STEP_UP_REQUIRED", message: "يرجى إعادة التحقق بكلمة المرور أولاً" },
      { status: 403 },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "بيانات غير صالحة" },
      { status: 400 },
    );
  }

  const { currentPassword, newEmail } = parsed.data;
  const normalized = newEmail.toLowerCase();

  const full = await db.user.findUnique({
    where: { id: user.id },
    select: { password: true, email: true },
  });
  if (!full || !(await verifyPassword(currentPassword, full.password))) {
    logSecurityEvent({
      action: "ADMIN_EMAIL_FAILED",
      userId: user.id,
      ip,
      status: "FAILURE",
    });
    return NextResponse.json({ error: "كلمة المرور غير صحيحة" }, { status: 401 });
  }

  if (full.email.toLowerCase() === normalized) {
    return NextResponse.json({ email: full.email, unchanged: true });
  }

  const conflict = await db.user.findUnique({
    where: { email: normalized },
    select: { id: true },
  });
  if (conflict) {
    return NextResponse.json({ error: "هذا البريد مستخدم لحساب آخر" }, { status: 409 });
  }

  const updated = await db.user.update({
    where: { id: user.id },
    data: { email: normalized },
    select: { email: true },
  });

  await logAudit({
    actorId: user.id,
    actorName: user.name,
    action: AUDIT_ACTIONS.ADMIN_EMAIL_CHANGED,
    targetType: "User",
    targetId: user.id,
    metadata: { changed: true },
  });
  await broadcastUserUpdate({ userId: user.id, action: "updated" });

  return NextResponse.json({ email: updated.email });
}
