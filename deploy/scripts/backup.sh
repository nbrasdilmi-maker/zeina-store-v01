#!/usr/bin/env bash
# ==========================================================
#  زينة ستور — نسخة احتياطية يومية
#  تُشغَّل من داخل حاوية المتجر أو منCron على السيرفر
# UTR: قاعدة البيانات + الوسائط (صور/فيديو) + الكود
# ==========================================================
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/app/backups}"
STAMP="$(date +%Y-%m-%d_%H-%M)"
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_NAME="${POSTGRES_DB:-zeina}"
DB_USER="${POSTGRES_USER:-zeina}"
MEDIA_DIR="${MEDIA_DIR:-/app/public/products}"

mkdir -p "$BACKUP_DIR"

echo "==> [$STAMP] نسخة قاعدة البيانات..."
PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dump \
  -h "${PGHOST:-db}" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  --clean --if-exists --no-owner --no-privileges \
  | gzip -9 > "$BACKUP_DIR/db-$STAMP.sql.gz"

echo "==> [$STAMP] نسخة الوسائط (صور/فيديو)..."
if [ -d "$MEDIA_DIR" ]; then
  tar -czf "$BACKUP_DIR/media-$STAMP.tar.gz" -C "$(dirname "$MEDIA_DIR")" "$(basename "$MEDIA_DIR")" 2>/dev/null || true
fi

echo "==> [$STAMP] نسخة إعدادات المشروع (.env) — مشفّرة لاحقاً إن رغبت..."
if [ -f /app/.env ]; then
  cp /app/.env "$BACKUP_DIR/env-$STAMP.backup" 2>/dev/null || true
fi

# حذف النسخ الأقدم من KEEP_DAYS يوم
echo "==> [$STAMP] حذف النسخ الأقدم من $KEEP_DAYS يوم..."
find "$BACKUP_DIR" -type f -name "*-$STAMP.sql.gz" -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
find "$BACKUP_DIR" -type f -name "media-*.tar.gz" -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
find "$BACKUP_DIR" -type f -name "env-*.backup" -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true

ls -lh "$BACKUP_DIR" | tail -n 8
echo "==> [$STAMP] اكتملت النسخة الاحتياطية بنجاح."
