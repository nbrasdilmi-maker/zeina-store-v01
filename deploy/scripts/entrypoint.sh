#!/bin/sh
# ==========================================================
#  زينة ستور — نقطة تشغيل الحاوية
#  الترتيب: تجهيز الوسائط → المخططات → البذر الأساسي → بذور الكتالوج → التشغيل
# ==========================================================
set -e

echo "==> [1/6] تجهيز مجلد الوسائط (الصور والفيديوهات)"
if [ -d "/opt/seed-media/products" ]; then
  mkdir -p /app/public/products
  if [ -z "$(ls -A /app/public/products 2>/dev/null)" ]; then
    echo "    نسخ الوسائط الأساسية من الصورة إلى وحدة التخزين الدائمة..."
    cp -r /opt/seed-media/products/. /app/public/products/ 2>/dev/null || true
  else
    echo "    توجد وسائط محفوظة مسبقاً — تم التخطي."
  fi
fi

echo "==> [2/6] الترحيلات تتم عبر خدمة migrate المنفصلة عند النشر (ZS-06) — تُتخطى هنا عمداً"
# كانت هنا: npx prisma migrate deploy (ببيانات المالك) — أُزيلت لفصل الصلاحيات.
# النشر: docker compose --profile tools run --rm migrate ثم up -d

echo "==> [3/6] البذر الأساسي (اختياري — يتطلب RUN_SEED=true)"
if [ "$RUN_SEED" = "true" ]; then
  npx tsx prisma/seed.ts || echo "    ⚠️  تخطّي البذر الأساسي"
else
  echo "    تخطّي البذر الأساسي (RUN_SEED غير مفعّل)."
fi

# P2-EXEC: بذور الكتالوج معطّلة افتراضياً — تُعيد إنشاء بيانات محذوفة.
# تفعيلها اختياري صراحةً عبر RUN_CATALOG_SEEDS=true (لتهيئة متجر جديد فقط).
if [ "${RUN_CATALOG_SEEDS:-false}" = "true" ]; then
  echo "==> [4/6] بذور الكتالوج (أقسام + منتجات + فئات فرعية) — عملية آمنة ومتكررة"
  node prisma/seed-governorates.cjs || echo "    ⚠️  تخطّي بذور المحافظات"
  node prisma/seed-niceone-categories.cjs || echo "    ⚠️  تخطّي بذور الأقسام"
  node prisma/seed-facebook-products.cjs || echo "    ⚠️  تخطّي بذور المنتجات"
  node prisma/seed-assign-facebook-categories.cjs || echo "    ⚠️  تخطّي ربط منتجات فيسبوك بالأقسام"
  node prisma/seed-niceone-subcategories.cjs || echo "    ⚠️  تخطّي بذور الفئات الفرعية"
else
  echo "==> [4/6] تخطّي بذور الكتالوج (RUN_CATALOG_SEEDS != true) — الحفاظ على البيانات الحالية."
fi

echo "==> [5/6] فحص سلامة البيانات"
node prisma/verify-catalog.cjs || echo "    ⚠️  اكتمل الفحص مع ملاحظات"

echo "==> [6/6] تشغيل التطبيق عبر PM2"
exec pm2-runtime ecosystem.config.cjs
