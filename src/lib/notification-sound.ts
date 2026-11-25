"use client";

/**
 * زينة ستور — صوت الإشعارات الموحّد
 * ----------------------------------------------------------------------------
 * ملف الصوت: `public/sounds/notify.mp3` ⇒ يُخدَّم على `/sounds/notify.mp3`.
 *
 * - الإشعارات الداخلية (Socket.io) تُشغّل الصوت مباشرة عبر `playNotificationSound()`.
 * - الإشعارات الخارجية (Web Push): Service Worker لا يستطيع تشغيل صوت بنفسه،
 *   لذا يُرسل رسالة للصفحة المفتوحة (`zeina:push`) فتشغّل نفس الصوت.
 *   وإذا كان التطبيق مغلقاً يشغّل النظام صوت الإشعار الافتراضي.
 *
 * قيود المتصفح: التشغيل التلقائي ممنوع قبل تفاعل المستخدم، لذا نُجهّز الصوت
 * بهدوء عند أول نقرة/لمسة/مفتاح (`installNotificationSoundUnlock`) ثم يعمل
 * تلقائياً بعد ذلك.
 */

const SOUND_SRC = "/sounds/notify.mp3";
/** حد أدنى بين صوتين متتاليين لمنع تراكم الأصوات عند وصول دفعة إشعارات. */
const MIN_INTERVAL_MS = 900;
const VOLUME = 0.8;

let audioEl: HTMLAudioElement | null = null;
let lastPlayedAt = 0;
let unlockInstalled = false;

function getAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (audioEl) return audioEl;
  try {
    audioEl = new Audio(SOUND_SRC);
    audioEl.preload = "auto";
    audioEl.volume = VOLUME;
    audioEl.setAttribute("aria-hidden", "true");
  } catch {
    audioEl = null;
  }
  return audioEl;
}

/** تجهيز صامت ضمن أول تفاعل حقيقي من المستخدم (يفكّ قفل التشغيل التلقائي). */
function primeAudio(): void {
  const el = getAudio();
  if (!el) return;
  try {
    el.volume = 0;
    const result = el.play();
    if (result && typeof result.then === "function") {
      result
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = VOLUME;
        })
        .catch(() => {
          el.volume = VOLUME;
        });
    } else {
      el.pause();
      el.currentTime = 0;
      el.volume = VOLUME;
    }
  } catch {
    el.volume = VOLUME;
  }
}

/**
 * تثبيت مستمع «أول تفاعل» مرة واحدة. يعيد دالة تنظيف آمنة.
 * تُستدعى من المستمع اللحظي العام (RootLayout) فتعمل في كل الصفحات والأدوار.
 */
export function installNotificationSoundUnlock(): () => void {
  if (typeof window === "undefined") return () => {};
  if (unlockInstalled) return () => {};
  unlockInstalled = true;

  const events = ["pointerdown", "keydown", "touchstart"] as const;
  const unlock = () => {
    primeAudio();
    events.forEach((name) => window.removeEventListener(name, unlock));
  };

  events.forEach((name) =>
    window.addEventListener(name, unlock, { once: true, passive: true }),
  );

  return () => {
    events.forEach((name) => window.removeEventListener(name, unlock));
    unlockInstalled = false;
  };
}

/** تشغيل صوت الإشعار (لا يرمي استثناءً أبداً — يفشل بصمت قبل تفاعل المستخدم). */
export function playNotificationSound(): void {
  if (typeof window === "undefined") return;

  const now = Date.now();
  if (now - lastPlayedAt < MIN_INTERVAL_MS) return;
  lastPlayedAt = now;

  const el = getAudio();
  if (!el) return;

  try {
    el.volume = VOLUME;
    el.currentTime = 0;
  } catch {
    // بعض المتصفحات ترفض currentTime قبل تحميل البيانات — نتجاهل ونكمل التشغيل.
  }

  try {
    const result = el.play();
    if (result && typeof result.catch === "function") {
      result.catch(() => {
        // الحظر التلقائي يعني أن المستخدم لم يتفاعل بعد — أول نقرة ستُفعّله.
      });
    }
  } catch {
    // تجاهل: الصوت ليس حرجاً لاستمرار الواجهة.
  }
}
