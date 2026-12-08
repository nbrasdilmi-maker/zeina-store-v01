/* eslint-disable no-undef */
/**
 * زينة ستور — Service Worker
 * - استقبال إشعارات Web Push وعرضها
 * - فتح التطبيق عند النقر على الإشعار
 * - التخزين المؤقت للملفات الأساسية (أداء أفضل على الجوال)
 */
const CACHE_NAME = "zeina-v3";
const MAX_ENTRIES = 60;
const CORE_ASSETS = [
  "/",
  "/categories",
  "/products",
  "/offline.html",
  "/sounds/notify.mp3",
];
const CORE_PATHS = new Set(CORE_ASSETS);

/** ما يستحق التخزين: رد ناجح، وليس فيديو ولا مضاعفة لكاش Cloudflare/Next. */
function shouldCache(request, response) {
  if (!response || !response.ok || response.type !== "basic") return false;
  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/")) return false;
  if (path.startsWith("/_next/")) return false;
  if (path.startsWith("/cdn-cgi/")) return false;
  if (path === "/sw.js" || path === "/manifest.json") return false;
  if (path.startsWith("/uploads/") && /\.(mp4|webm|mov|m4v)$/i.test(path)) return false;
  // صفحات فيها بيانات مستخدم — لا تُخزَّن في متصفح مشترك.
  if (/^\/(admin|dashboard|cart|checkout|wishlist|me|auth)(\/|$)/.test(path)) return false;
  return true;
}

/** حذف الأقدم عند تجاوز السقف، مع إبقاء الملفات الأساسية للوضع بدون إنترنت. */
async function prune(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  const removable = keys.filter(
    (req) => !CORE_PATHS.has(new URL(req.url).pathname),
  );
  const excess = keys.length - MAX_ENTRIES;
  await Promise.all(removable.slice(0, excess).map((req) => cache.delete(req)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (shouldCache(request, response)) {
          const copy = response.clone();
          caches
            .open(CACHE_NAME)
            .then(async (cache) => {
              await cache.put(request, copy);
              await prune(cache);
            })
            .catch(() => undefined);
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match("/offline.html")),
      ),
  );
});

/* ============ استقبال الإشعارات ============ */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "زينة ستور", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "زينة ستور ✨";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icons/icon-192.png",
    badge: payload.badge || "/icons/badge-96.png",
    image: payload.image,
    tag: payload.tag || "zeina-notification",
    renotify: true,
    data: {
      url: payload.url || "/",
      ...(payload.data || {}),
    },
    vibrate: [80, 40, 80],
    // Service Worker لا يستطيع تشغيل ملف صوتي؛ نترك صوت النظام مسموحاً،
    // ونُبلّغ أي نافذة مفتوحة لتشغيل /sounds/notify.mp3 (نفس الصوت الداخلي).
    silent: false,
  };

  event.waitUntil(
    self.registration.showNotification(title, options).then(() =>
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clientList) => {
          clientList.forEach((client) => {
            try {
              client.postMessage({
                type: "zeina:push",
                title,
                body: options.body,
                url: options.data.url,
              });
            } catch {
              // نافذة مغلقة/غير قابلة للرسائل — لا شيء نفعله.
            }
          });
        })
        .catch(() => undefined),
    ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
