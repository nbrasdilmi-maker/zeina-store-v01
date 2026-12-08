#!/usr/bin/env bash
# ==========================================================
#  زينة ستور — نسخة المضيف الاحتياطية اليومية (الطبقة 2)
#  يُشغَّل من المضيف (Cron) وليس من داخل حاوية المتجر.
#  يستبدل backup.sh القديم المعطوب (ZS-11).
# ==========================================================
set -euo pipefail
umask 077
PROJECT=/opt/zeina
BACKUP_DIR=/opt/zeina-backups
KEEP_DAYS=14
STAMP="$(date +%F_%H-%M)"
mkdir -p "$BACKUP_DIR"

# 1) قاعدة البيانات: نسخة متسقة بصيغة custom (لملف مؤقت أولاً)
docker exec zeina-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -Z 6' > "$BACKUP_DIR/db-$STAMP.dump.tmp"

# 2) تحقق أن الملف قابل للقراءة قبل اعتماده
docker exec -i zeina-db pg_restore --list < "$BACKUP_DIR/db-$STAMP.dump.tmp" > /dev/null
mv "$BACKUP_DIR/db-$STAMP.dump.tmp" "$BACKUP_DIR/db-$STAMP.dump"

# 3) الصور والفيديو المرفوعة: نسخة كاملة كل أحد (يوم 7)
if [ "$(date +%u)" = "7" ]; then
  tar -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" -C "$PROJECT/deploy/data" uploads
fi

# 4) حذف الأقدم من KEEP_DAYS (يعمل فعلاً — نمط باسم ثابت لا بالبصمة)
find "$BACKUP_DIR" -type f -name 'db-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -type f -name 'uploads-*.tar.gz' -mtime +28 -delete

echo "OK $STAMP $(du -sh "$BACKUP_DIR" | cut -f1)"

# 5) الطبقة 3 (خارج السيرفر مشفّرة): فعّل هذا السطر بعد إعداد remote باسم offsite-crypt في rclone
# rclone copy "$BACKUP_DIR" offsite-crypt: --max-age 8d --transfers 2 --log-level ERROR
