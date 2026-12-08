import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { verifyAuth } from "@/lib/auth";
import { getUserPermissions } from "@/lib/admin-api";
import { hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const ROOT = path.resolve(process.env.MEDIA_ROOT || "/app/public/uploads");
const MIME: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

/**
 * ZS-03: إثباتات الدفع خاصة — لا تُخدم علناً من القرص.
 * يصلها الطلب عبر rewrite من /uploads/Payment_Proofs/* (نفس الروابط المخزّنة في القاعدة)
 * وتُسلَّم بعد التحقق: صاحب الإثبات نفسه، أو طاقم الإدارة (ADMIN/AGENT).
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path: parts } = await ctx.params;
  if (parts[0] !== "Payment_Proofs") {
    return new NextResponse("Not found", { status: 404 });
  }

  const user = await verifyAuth(req);
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const owner = parts[1]?.startsWith("User_") ? parts[1].slice(5) : null;
  // صاحب الطلب، أو الإدارة، أو من لديه صلاحية تأكيد الدفع (confirmPayments)
  const permissions = await getUserPermissions(user.id, user.role);
  const allowed =
    user.role === "ADMIN" ||
    hasPermission(permissions, "confirmPayments") ||
    (owner !== null && owner === user.id);
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });

  const abs = path.resolve(ROOT, ...parts);
  if (!abs.startsWith(ROOT + path.sep)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const type = MIME[path.extname(abs).toLowerCase()];
  if (!type) return new NextResponse("Not found", { status: 404 });

  try {
    const data = await readFile(abs);
    return new NextResponse(data, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
