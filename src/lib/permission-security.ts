import { decryptData, encryptData } from "@/lib/security";
import { parsePermissions } from "@/lib/permissions";

/**
 * ختم آمن لقائمة الصلاحيات المخزَّنة في User.permissions.
 * - القيم الجديدة تُخزَّن مشفّرة (AES-256-GCM) ببادئة `enc2:`.
 * - أي قيمة مشفّرة فاسدة أو معدَّلة تُرفض بالكامل ( fail-closed ).
 * - القيم غير المختومة تُقرأ كنص قديم فقط أثناء فترة الانتقال،
 *   ثم تُزال بعد هجرة البيانات إلى الشكل المشفّر.
 */
const PREFIX = "enc2:";

export function sealPermissions(list: string[]): string {
    return PREFIX + encryptData(JSON.stringify(list));
}

export function unsealPermissions(raw?: string | null): {
    permissions: string[];
    sealed: boolean;
} {
    if (!raw) return { permissions: [], sealed: false };

    if (raw.startsWith(PREFIX)) {
        try {
            const plain = decryptData(raw.slice(PREFIX.length));
            // فشل فك التشفير يعيد decryptData النص كما هو — نرفضه صراحةً.
            if (plain === raw.slice(PREFIX.length)) return { permissions: [], sealed: true };
            const parsed = JSON.parse(plain);
            if (!Array.isArray(parsed)) return { permissions: [], sealed: true };
            return {
                permissions: parsed.filter((k): k is string => typeof k === "string"),
                sealed: true,
            };
        } catch {
            return { permissions: [], sealed: true };
        }
    }

    // مسار انتقالي مؤقت: نص عادي قديم
    return { permissions: parsePermissions(raw), sealed: false };
}
