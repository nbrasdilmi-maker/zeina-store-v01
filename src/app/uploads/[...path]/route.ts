import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";

/**
 * تقديم ملفات الرفع المحلية في التطوير (بورت 3000).
 * الإنتاج يقدّمها nginx مباشرة من القرص قبل أن يصل الطلب هنا،
 * فهذا المسار لمعادلة بيئة التطوير فقط: يقرأ من نفس MEDIA_ROOT
 * الذي تكتب فيه نقطة الرفع في البيئتين، باحتواء صارم داخل الجذر.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MEDIA_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await params;
  if (!segments?.length || segments.some((s) => !s || s === ".." || s.includes("\\"))) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }

  const root = path.resolve(MEDIA_ROOT);
  const absolute = path.resolve(path.join(root, ...segments));
  if (!absolute.startsWith(root + path.sep)) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }

  const mimeType = MIME_BY_EXT[path.extname(absolute).toLowerCase()];
  if (!mimeType) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }

  try {
    const info = await stat(absolute);
    if (!info.isFile()) {
      return NextResponse.json({ error: "غير موجود" }, { status: 404 });
    }
    const stream = createReadStream(absolute);
    return new Response(Readable.toWeb(stream) as BodyInit, {
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(info.size),
        "Cache-Control": "public, max-age=2592000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }
}
