/**
 * ⚡ الطبقة اللحظية الداخلية (Socket.io + Redis)
 * - تعمل داخل السيرفر (Docker) — بلا Pusher ولا أي خدمة خارجية.
 * - نفس واجهة الاستخدام التي كان يعتمدها الكود على pusherClient/pusherServer
 *   ⇒ تغييرات محدودة في المكوّنات.
 */
import { io, type Socket } from "socket.io-client";

// P2-A: غياب المتغير ⇒ undefined (socket.io-client يفسّره كـ"نفس الأصل").
// لا نستخدم "" لأنها تُحوَّل إلى "http://" بلا host فتنكسر المصافحة.
export const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL || undefined;

export const CHANNELS = {
  /** تحديثات عامة (منتجات، أقسام، بنرات) */
  PUBLIC: "store:public",
  /** إشعارات مستخدم واحد */
  user: (userId: string) => `user:${userId}`,
  /** قناة الإدارة — تحديثات المستخدمين/الصلاحيات (للأدمن فقط) */
  ADMIN: "role:ADMIN",
  /** محادثة بين طرفين */
} as const;

export interface RealtimeEvent {
  type: string;
  payload?: unknown;
}

type Handler = (payload: any) => void;

// يُسجَّل خطأ الاتصال مرة واحدة فقط لتشخيص تأخر الإشعارات دون إغراق الكونسول.
let warnedConnectError = false;

/**
 * اشتراك في قناة لحظية (يعمل في المتصفح فقط).
 * يعيد دالة لإلغاء الاشتراك.
 */
export function subscribeToChannel(
  channel: string,
  eventName: string,
  handler: Handler,
  options?: { onReconnect?: () => void },
): () => void {
  if (typeof window === "undefined") return () => {};

  let socket: Socket | null = null;
  let isFirstConnect = true;

  const connect = () => {
    socket = io(REALTIME_URL, {
      // forceNew: سوكت معزول لكل اشتراك كي لا يقتل تنظيفُ اشتراكٍ واحد
      // (removeAllListeners/disconnect) بقيةَ الاشتراكات على سوكت مشترك.
      forceNew: true,
      // SEC-GUIDE 1/4: كوكي الجلسة يُرسل في المصافحة للمصادقة.
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
      timeout: 8000,
    });

    socket.on("connect", () => {
      socket?.emit("join", channel);
      // عند إعادة الاتصال فاتتنا أحداث الفترة المنقطعة (لا إعادة إرسال خادمياً):
      // نُعلم المشترك ليعيد جلب بياناته الحالية بدل انتظار حدث تالٍ مجهول.
      if (!isFirstConnect) {
        try {
          options?.onReconnect?.();
        } catch {
          /* تجاهل — الجلب التالي سيغطي */
        }
      }
      isFirstConnect = false;
    });

    socket.on("connect_error", (error: Error) => {
      if (!warnedConnectError) {
        console.warn(
          "[realtime] تعذّر الاتصال بالخادم اللحظي — الإشعارات ستعتمد على الفحص الدوري:",
          error?.message || "خطأ غير معروف",
        );
        warnedConnectError = true;
      }
    });

    socket.on(eventName, (data: any) => {
      try {
        handler(data);
      } catch (error) {
        console.error("خطأ في معالجة الحدث اللحظي:", error);
      }
    });
  };

  connect();

  return () => {
    if (socket) {
      socket.emit("leave", channel);
      socket.removeAllListeners();
      socket.disconnect();
      socket = null;
    }
  };
}

/**
 * معرّف جلسة العميل الثابت (يُرسل مع الرسالة لمنع تكرارها — تأثير الصدى).
 */
export function getClientSessionId(): string {
  if (typeof window === "undefined") return "";
  const KEY = "zeina_client_session";
  let id = window.localStorage.getItem(KEY);
  if (!id) {
    id = `c-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    window.localStorage.setItem(KEY, id);
  }
  return id;
}

/**
 * إرسال حدث من العميل إلى الخادم/العملاء الآخرين في نفس القناة.
 * يُستخدم لمؤشر الكتابة (client-typing).
 */
export function emitClientEvent(
  channel: string,
  eventName: string,
  payload: unknown,
): void {
  if (typeof window === "undefined") return;
  try {
    const socket = io(REALTIME_URL, {
      // P2-A: إرسال كوكي الجلسة في مصافحة الأحداث أيضاً (مطلوب لـ io.use).
      // forceNew: سوكت مؤقت معزول لا يشارك اتصالات الاشتراكات الأخرى.
      forceNew: true,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      timeout: 8000,
    });
    socket.on("connect", () => {
      socket.emit("join", channel);
      socket.emit(eventName, payload);
      setTimeout(() => {
        socket.emit("leave", channel);
        socket.disconnect();
      }, 1500);
    });
  } catch {
    /* تجاهل */
  }
}
