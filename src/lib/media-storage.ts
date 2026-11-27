/**
 * 🗂️ إدارة تخزين الوسائط (داخلي بالكامل)
 * - يحفظ سجل كل ملف مرفوع (صورة/فيديو) في قاعدة البيانات.
 * - يوفّر إحصاءات المساحة + قائمة المرشّحات للحذف + سجل التدقيق.
 */
import { db } from "@/lib/db";
import { stat } from "node:fs/promises";

export type MediaKind = "IMAGE" | "VIDEO";

export interface SaveMediaAssetInput {
  url: string;
  absolutePath?: string | null;
  name?: string | null;
  mimeType?: string | null;
  size: number;
  kind: MediaKind;
  folder?: string | null;
  productId?: string | null;
  categoryId?: string | null;
  uploadedById?: string | null;
}

/** تسجيل أصل جديد (أو تحديث لو موجود بنفس الرابط) */
export async function saveMediaAsset(input: SaveMediaAssetInput) {
  const existing = await db.mediaAsset.findFirst({
    where: { url: input.url },
    select: { id: true },
  });

  const data = {
    url: input.url,
    absolutePath: input.absolutePath ?? null,
    name: input.name ?? null,
    mimeType: input.mimeType ?? null,
    size: input.size,
    kind: input.kind,
    folder: input.folder ?? null,
    productId: input.productId ?? null,
    categoryId: input.categoryId ?? null,
    uploadedById: input.uploadedById ?? null,
    lastSeenAt: new Date(),
  };

  if (existing) {
    return db.mediaAsset.update({ where: { id: existing.id }, data });
  }

  return db.mediaAsset.create({ data });
}

/** إحصاء المساحة المستخدمة من مجلد الوسائط */
export async function getMediaDiskUsage(root: string) {
  const totalBytes = { images: 0, videos: 0, files: 0, count: 0 };

  async function walk(dir: string) {
    const { readdir } = await import("node:fs/promises");
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      try {
        const info = await stat(full);
        totalBytes.files += 1;
        totalBytes.count += 1;
        if (/\.(mp4|mov|webm|m4v)$/i.test(entry.name)) {
          totalBytes.videos += info.size;
        } else {
          totalBytes.images += info.size;
        }
      } catch {
        /* تجاهل */
      }
    }
  }

  await walk(root);

  return {
    ...totalBytes,
    imagesMB: Math.round((totalBytes.images / 1024 / 1024) * 10) / 10,
    videosMB: Math.round((totalBytes.videos / 1024 / 1024) * 10) / 10,
    totalMB: Math.round((totalBytes.files / 1024 / 1024) * 10) / 10,
  };
}

/** نسبة امتلاء القرص من مساحة الخادم المعروفة */
export async function getDiskUsagePercent(root: string) {
  const usage = await getMediaDiskUsage(root);
  const quotaBytes = Number(process.env.MEDIA_QUOTA_MB || "51200") * 1024 * 1024;
  const percent = Math.min(100, Math.round((usage.files / quotaBytes) * 1000) / 10);
  return { ...usage, quotaMB: quotaBytes / 1024 / 1024, percent };
}

/** المرشّحات الذكية للحذف (لا يحذف شيء — عرض فقط) */
export async function getCleanupCandidates() {
  const assets = await db.mediaAsset.findMany({
    orderBy: { size: "desc" },
    include: {
      product: { select: { id: true, nameAr: true, isActive: true } },
      uploadedBy: { select: { id: true, name: true, role: true } },
    },
  });

  const candidates = assets
    .map((asset) => {
      const reasons: string[] = [];
      const ageDays = Math.floor(
        (Date.now() - new Date(asset.createdAt).getTime()) / 86400000,
      );

      if (!asset.productId) reasons.push("غير مرتبط بأي منتج");
      else if (!asset.product?.isActive) reasons.push("منتجه غير نشط");
      if (ageDays > 90) reasons.push(`قديم (${ageDays} يوم)`);
      if (asset.size > 5 * 1024 * 1024) reasons.push("حجم كبير");

      return {
        id: asset.id,
        url: asset.url,
        name: asset.name,
        kind: asset.kind,
        size: asset.size,
        sizeMB: Math.round((asset.size / 1024 / 1024) * 10) / 10,
        ageDays,
        folder: asset.folder,
        productId: asset.productId,
        productName: asset.product?.nameAr ?? null,
        uploadedByName: asset.uploadedBy?.name ?? null,
        reasons,
        suggested: reasons.length >= 2,
      };
    })
    .filter((item) => item.reasons.length > 0)
    .sort((a, b) => {
      if (a.suggested !== b.suggested) return a.suggested ? -1 : 1;
      return b.size - a.size;
    });

  const deletableBytes = candidates
    .filter((c) => c.suggested)
    .reduce((sum, c) => sum + c.size, 0);

  return {
    candidates,
    totalCandidates: candidates.length,
    suggestedCount: candidates.filter((c) => c.suggested).length,
    reclaimableMB: Math.round((deletableBytes / 1024 / 1024) * 10) / 10,
  };
}

/** تسجيل عملية حذف في سجل التدقيق */
export async function logMediaDeletion(input: {
  assetIds: string[];
  urls: string[];
  freedBytes: number;
  adminId: string;
  adminName?: string | null;
  note?: string | null;
}) {
  return db.mediaAudit.create({
    data: {
      assetIds: input.assetIds,
      urls: input.urls,
      freedBytes: input.freedBytes,
      adminId: input.adminId,
      adminName: input.adminName ?? null,
      note: input.note ?? null,
    },
  });
}
