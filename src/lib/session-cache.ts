/**
 * زينة ستور — كاش جلسة قصير جداً وآمن (H3)
 * ---------------------------------------------------------------------------
 * يخزّن إجابة واحدة فقط: «هذه الجلسة كانت نشطة قبل لحظات».
 * - لا يُخزَّن أي اسم/بريد/صلاحية/توكن.
 * - لا تُخزَّن إطلاقاً إجابة "غير نشط" ⇒ أي شك يعود إلى قاعدة البيانات.
 * - يُمسح فوراً عند إغلاق جلسة أو إغلاق كل جلسات المستخدم أو كشف إعادة استخدام.
 */
const ACTIVE_TTL_MS = 10_000;
const activeSessions = new Map<string, number>();

/** true يعني «مسموح مؤقتاً»؛ null يعني «اسأل قاعدة البيانات». */
export function peekActiveSession(sessionId: string): true | null {
  const expiresAt = activeSessions.get(sessionId);
  if (!expiresAt) return null;
  if (expiresAt <= Date.now()) {
    activeSessions.delete(sessionId);
    return null;
  }
  return true;
}

export function rememberActiveSession(sessionId: string): void {
  activeSessions.set(sessionId, Date.now() + ACTIVE_TTL_MS);
}

export function forgetSession(sessionId?: string | null): void {
  if (sessionId) activeSessions.delete(sessionId);
}

export function forgetAllSessions(): void {
  activeSessions.clear();
}
