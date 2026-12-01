// ==========================================================
//  زينة ستور — فحص صحة عام (Health Check)
//  يُستخدم من Docker Compose ومراقبة Uptime فقط.
//  لا مصادقة، ولا أي تفاصيل داخلية — إشارة "شغال/متوقف" فقط.
//  التفاصيل موجودة في /api/admin/health للمستخدم الأدمن فقط.
// ==========================================================
import { NextResponse } from "next/server";
import { checkDatabase } from "@/lib/health-checks";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await checkDatabase();
  const degraded = database !== "up";

  return NextResponse.json(
    { status: degraded ? "degraded" : "ok" },
    {
      status: degraded ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
