import { NextRequest, NextResponse } from "next/server";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { requirePermission } from "@/lib/admin-api";
import { db } from "@/lib/db";
import {
  getDiskUsagePercent,
  getCleanupCandidates,
  logMediaDeletion,
} from "@/lib/media-storage";

export const dynamic = "force-dynamic";

const MEDIA_ROOT = process.env.MEDIA_ROOT || "/app/public/uploads";
const ALERT_THRESHOLD = Number(process.env.MEDIA_ALERT_THRESHOLD || 80);

/** لوحة تخزين الوسائط — حسب الصلاحية */
async function requireStoragePermission(request: NextRequest, key: string) {
  const guard = await requirePermission(request, key);
  return guard.ok ? (guard.user as any) : null;
}

/**
 * GET /api/admin/storage
 *_usage + المرشّحات الذكية + سجل التدقيق
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireStoragePermission(request, "storage.view");
    if (!user) {
      return NextResponse.json(
        { error: "هذه اللوحة متاحة للمسؤول فقط" },
        { status: 403 },
      );
    }


    const [usage, cleanup, audits] = await Promise.all([
      getDiskUsagePercent(MEDIA_ROOT),
      getCleanupCandidates(),
      db.mediaAudit.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    const alert =
      usage.percent >= ALERT_THRESHOLD
        ? {
            level: "critical",
            message: `تنبيه: استهلاك تخزين الوسائط بلغ ${usage.percent}٪ من الحد المسموح (${ALERT_THRESHOLD}٪). راجع الملفات المرشّحة للحذف.`,
          }
        : null;

    return NextResponse.json({
      usage,
      threshold: ALERT_THRESHOLD,
      alert,
      cleanup,
      audits,
    });
  } catch (error) {
    console.error("Storage API error:", error);
    return NextResponse.json(
      { error: "تعذر تحميل بيانات التخزين" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/admin/storage
 * حذف ملفات **بموافقة صريحة من الأدمن** (لا حذف تلقائي إطلاقاً)
 * body: { assetIds: string[], note?: string }
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireStoragePermission(request, "storage.delete");
    if (!user) {
      return NextResponse.json(
        { error: "هذه اللوحة متاحة للمسؤول فقط" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const assetIds: string[] = Array.isArray(body?.assetIds)
      ? body.assetIds.filter((id: unknown) => typeof id === "string")
      : [];

    if (assetIds.length === 0) {
      return NextResponse.json(
        { error: "اختر ملفاً واحداً على الأقل للحذف" },
        { status: 400 },
      );
    }

    const assets = await db.mediaAsset.findMany({
      where: {
        id: { in: assetIds },
      },
      include: {
        product: { select: { id: true, nameAr: true, isActive: true } },
      },
    });

    if (assets.length === 0) {
      return NextResponse.json(
        { error: "لم يتم العثور على الملفات المحددة" },
        { status: 404 },
      );
    }

    // حماية: لا نحذف ملفاً ما زال مرتبطاً بمنتج نشط
    const protectedAssets = assets.filter(
      (asset) => asset.productId && asset.product?.isActive,
    );

    const deletable = assets.filter(
      (asset) => !(asset.productId && asset.product?.isActive),
    );

    let freedBytes = 0;
    const deletedUrls: string[] = [];

    for (const asset of deletable) {
      try {
        const absolute = asset.absolutePath
          ? path.resolve(asset.absolutePath)
          : path.resolve(path.join(MEDIA_ROOT, asset.url.replace(/^\/+/, "")));

        // منع الخروج من مجلد الوسائط (أمان)
        if (!absolute.startsWith(path.resolve(MEDIA_ROOT))) {
          console.warn("تخطّي ملف خارج مجلد الوسائط:", absolute);
          continue;
        }

        await unlink(absolute);
        deletedUrls.push(asset.url);
        freedBytes += asset.size;
      } catch (error: any) {
        if (error?.code !== "ENOENT") {
          console.error("تعذر حذف الملف:", asset.url, error?.message);
        } else {
          deletedUrls.push(asset.url);
          freedBytes += asset.size;
        }
      }
    }

    // إزالة السجلات من قاعدة البيانات + تسجيل العملية
    await db.mediaAsset.deleteMany({
      where: { id: { in: deletable.map((a) => a.id) } },
    });

    if (deletedUrls.length > 0) {
      await logMediaDeletion({
        assetIds: deletable.map((a) => a.id),
        urls: deletedUrls,
        freedBytes,
        adminId: user.id,
        adminName: user.name,
        note: body?.note || null,
      });
    }

    return NextResponse.json({
      success: true,
      deleted: deletedUrls.length,
      skippedProtected: protectedAssets.length,
      freedMB: Math.round((freedBytes / 1024 / 1024) * 10) / 10,
      message:
        deletedUrls.length > 0
          ? `تم حذف ${deletedUrls.length} ملف وتحرير ${Math.round(
              (freedBytes / 1024 / 1024) * 10,
            )} ميجابايت`
          : "لم يتم حذف أي ملف",
    });
  } catch (error) {
    console.error("Storage delete error:", error);
    return NextResponse.json(
      { error: "تعذر تنفيذ عملية الحذف" },
      { status: 500 },
    );
  }
}
