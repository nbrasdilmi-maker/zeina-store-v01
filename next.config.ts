/**
 * @type {import('next').NextConfig}
 *
 * ملاحظة أمنية مهمة:
 * - لا تُضف هنا ترويسات CORS مفتوحة (Allow-Origin: *). الحماية الحقيقية
 *   تُدار في `src/proxy.ts` بقائمة النطاقات المسموحة (ALLOWED_ORIGINS).
 * - أي إضافة لـ Access-Control-Allow-Origin: * مع Allow-Credentials: true
 *   تسمح لأي موقع بقراءة استجابات الـ API带着 الكوكيز (سرقة جلسة).
 */
/**
 * D1: نسخ الكتالوج المصادَق عليها (all=true أو كوكي جلسة أو Bearer)
 * لا تُخزَّن عند أي وسيط؛ نسخة الزائر المجهول وحدها تُخزَّن 60 ثانية.
 */
const PRIVATE_NO_STORE = [{ key: "Cache-Control", value: "private, no-store" }];
const CATALOG_CACHE = [
    {
        key: "Cache-Control",
        value: "public, max-age=0, s-maxage=60, stale-while-revalidate=30",
    },
];
const CATALOG_SOURCES = [
    "/api/(products|categories|brands|banners|advertisements|search-index)/:path*",
    "/api/storefront/new-arrivals/:path*",
];
const AUTH_VARIANT_CONDITIONS = [
    { type: "query", key: "all", value: "true" },
    { type: "cookie", key: "access_token" },
    { type: "cookie", key: "token" },
    { type: "header", key: "authorization" },
];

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
    // ZS-03: إثباتات الدفع تمر بمسار متحقق الهوية بدل الخدمة العامة من القرص
    async rewrites() {
        return [
            {
                source: "/uploads/Payment_Proofs/:path*",
                destination: "/api/private-media/Payment_Proofs/:path*",
            },
        ];
    },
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
            // D1: النسخ المصادَق عليها / نسخة all=true تُوسَم private دائماً،
            // قبل أي قاعدة كاش عامة (ترتيب القواعد: الأخص أولاً).
            ...CATALOG_SOURCES.flatMap((source) =>
                AUTH_VARIANT_CONDITIONS.map((has) => ({
                    source,
                    has: [has],
                    headers: PRIVATE_NO_STORE,
                })),
            ),
            {
                // كتالوج عام فقط (زائر مجهول بلا all=true): يُخزَّن 60 ثانية عند الوسيط،
                // والمتصفح يعيد التحقق كل مرة ⇒ لا بيانات قديمة للمستخدم.
                source: CATALOG_SOURCES[0],
                missing: AUTH_VARIANT_CONDITIONS,
                headers: CATALOG_CACHE,
            },
            {
                source: CATALOG_SOURCES[1],
                missing: AUTH_VARIANT_CONDITIONS,
                headers: CATALOG_CACHE,
            },
        ];
    },
};

export default nextConfig;
