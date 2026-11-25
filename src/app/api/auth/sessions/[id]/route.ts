import { verifyAuth } from "@/lib/auth";
import { renameDevice, revokeSession } from "@/lib/session";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

/** DELETE /api/auth/sessions/:id — إلغاء جهاز محدد. */
export async function DELETE(request: NextRequest, { params }: Params) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await params;
  const ok = await revokeSession(id, "DEVICE_REVOKED", user.id);
  if (!ok) return NextResponse.json({ error: "الجلسة غير موجودة" }, { status: 404 });
  return NextResponse.json({ success: true });
}

/** PATCH /api/auth/sessions/:id — إعادة تسمية الجهاز. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await params;
  try {
    const body = await request.json();
    const label = z.string().min(1).max(60).parse(body.label);
    const ok = await renameDevice(user.id, id, label);
    if (!ok) return NextResponse.json({ error: "الجلسة غير موجودة" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "اسم الجهاز غير صالح" }, { status: 400 });
  }
}
