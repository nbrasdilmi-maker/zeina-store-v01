/**
 * @type {import('next').NextConfig}
 *
 * ملاحظة أمنية مهمة:
 * - لا تُضف هنا ترويسات CORS مفتوحة (Allow-Origin: *). الحماية الحقيقية
 *   تُدار في `src/proxy.ts` بقائمة النطاقات المسموحة (ALLOWED_ORIGINS).
 * - أي إضافة لـ Access-Control-Allow-Origin: * مع Allow-Credentials: true
 *   تسمح لأي موقع بقراءة استجابات الـ API带着 الكوكيز (سرقة جلسة).
 */
const nextConfig = {
    typescript: {
        ignoreBuildErrors: false,
    },
    reactStrictMode: true,
    // تحسين صور المتجر تلقائيًا إلى AVIF/WebP عند استخدام next/image.
    images: {
        // مؤقت: تعطيل مُحسِّن Next للصور حتى تُقدَّم /uploads مباشرة من Nginx داخل Docker.
        // يُعاد تفعيله قبل الإنتاج — انظر: توثيق-المراحل-المؤجلة-قبل-الإنتاج.md
        unoptimized: true,
        formats: ["image/avif", "image/webp"],
        // النطاق الخارجي الوحيد المستخدم حاليًا في الواجهات هو Unsplash.
        remotePatterns: [
            {
                protocol: "https",
                hostname: "images.unsplash.com",
            },
        ],
        // تخزين مؤقت طويل للصور المحسّنة لتقليل إعادة المعالجة.
        minimumCacheTTL: 60 * 60 * 24 * 30,
    },
    // SEC-029: نطاقات التطوير المحلية فقط — أُزيلت العناوين القديمة المؤقتة.
    allowedDevOrigins: ["localhost"],
    async headers() {
        return [
            {
                source: "/:path*",
                headers: [
                    { key: "X-Content-Type-Options", value: "nosniff" },
                    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                    { key: "X-DNS-Prefetch-Control", value: "off" },
                ],
            },
            {
                // منع تخزين مسارات الحساب/الإدارة/الطلبات في الوسطيات.
                // تُستثنى نقاط الكتالوج العامة فقط — انظر القاعدتين أدناه.
                source: "/api/:path((?!products|categories|brands|banners|advertisements|storefront/new-arrivals|search-index).*)",
                headers: [{ key: "Cache-Control", value: "no-store" }],
            },
            {
                // كتالوج عام (بما فيها فهرس البحث): يُخزَّن 60 ثانية عند الوسيط (Cloudflare) فقط،
                // والمتصفح يعيد التحقق كل مرة ⇒ لا بيانات قديمة للمستخدم.
                source: "/api/(products|categories|brands|banners|advertisements|search-index)/:path*",
                headers: [
                    {
                        key: "Cache-Control",
                        value: "public, max-age=0, s-maxage=60, stale-while-revalidate=30",
                    },
                ],
            },
            {
                source: "/api/storefront/new-arrivals/:path*",
                headers: [
                    {
                        key: "Cache-Control",
                        value: "public, max-age=0, s-maxage=60, stale-while-revalidate=30",
                    },
                ],
            },
        ];
    },
};

export default nextConfig;
