/** منطق ظهور الإعلانات المؤقتة — مصدر واحد للمتجر ولوحة الإدارة. */
export interface AdVisibilityLike {
  isActive: boolean;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  durationType?: string | null;
  durationValue?: number | null;
  createdAt?: Date | string | null;
}

const HOUR = 3600_000;

function durationMs(type: string | null | undefined, value: number | null | undefined): number | null {
  if (!type || !value || value <= 0) return null;
  switch (type.toUpperCase()) {
    case "HOURS":
    case "CUSTOM":
      return value * HOUR;
    case "DAILY":
      return value * 24 * HOUR;
    case "WEEKLY":
      return value * 7 * 24 * HOUR;
    case "MONTHLY":
      return value * 30 * 24 * HOUR;
    case "ONCE":
      return null;
    default:
      return null;
  }
}

export function isAdVisible(ad: AdVisibilityLike, now = new Date()): boolean {
  if (!ad.isActive) return false;
  if (ad.startDate && now < new Date(ad.startDate)) return false;
  if (ad.endDate && now > new Date(ad.endDate)) return false;

  if (!ad.endDate) {
    const span = durationMs(ad.durationType, ad.durationValue);
    if (span) {
      const start = new Date(ad.startDate ?? ad.createdAt ?? now);
      if (now.getTime() - start.getTime() > span) return false;
    }
  }
  return true;
}
