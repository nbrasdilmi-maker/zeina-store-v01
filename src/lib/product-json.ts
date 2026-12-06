import { Prisma } from "@prisma/client";

/**
 * L3: تحويل قيمة واجهة (نص JSON من النموذج القديم أو مصفوفة جاهزة)
 * إلى قيمة Json صالحة لحقل Prisma.
 * - undefined يبقى undefined (لا تغيير عند التحديث الجزئي).
 * - نص فارغ => null.
 * - نص JSON صالح => القيمة المفكوكة.
 * - نص آخر => النص نفسه كقيمة Json نصية (لا يُفقد شيء).
 * - مصفوفة/كائن => كما هو.
 */
export function parseJsonField(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.DbNull;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return Prisma.DbNull;
    try {
      return JSON.parse(trimmed) as Prisma.InputJsonValue;
    } catch {
      return value;
    }
  }
  return value as Prisma.InputJsonValue;
}
