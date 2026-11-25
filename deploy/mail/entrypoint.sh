#!/bin/sh
# ==========================================================
#  زينة ستور — تشغيل خدمة البريد (Postfix)
#  يقرأ الإعدادات من متغيرات البيئة ويبني ملفات Postfix ثم يبدأه.
# ==========================================================
set -e

: "${MAIL_HOSTNAME:=mail.local}"
: "${MAIL_DOMAIN:=localhost}"
: "${RELAY_HOST:=smtp.mail.example.com}"
: "${RELAY_PORT:=587}"
: "${RELAY_USERNAME:=}"
: "${RELAY_PASSWORD:=}"
: "${MAIL_FROM:=no-reply@${MAIL_DOMAIN}}"

echo "[mail] relay → ${RELAY_HOST}:${RELAY_PORT} | domain=${MAIL_DOMAIN}"

# قوالب Postfix مع دعم متغيرات البيئة
if [ -f /etc/postfix/main.cf.template ]; then
  sed \
    -e "s|\${MAIL_HOSTNAME}|${MAIL_HOSTNAME}|g" \
    -e "s|\${MAIL_DOMAIN}|${MAIL_DOMAIN}|g" \
    -e "s|\${RELAY_HOST}|${RELAY_HOST}|g" \
    -e "s|\${RELAY_PORT}|${RELAY_PORT}|g" \
    /etc/postfix/main.cf.template > /etc/postfix/main.cf
fi

# بيانات المصادقة
if [ -n "$RELAY_USERNAME" ] && [ -n "$RELAY_PASSWORD" ]; then
  echo "${RELAY_USERNAME}:${RELAY_PASSWORD}" > /etc/postfix/sasl_passwd
  postmap hash:/etc/postfix/sasl_passwd
  chmod 600 /etc/postfix/sasl_passwd
  echo "[mail] مصادقة SMTP مفعّلة"
else
  echo "[mail] تحذير: لا توجد بيانات مصادقة — سيعمل الإرسال بلا مصادقة (للاختبار فقط)"
fi

# خريطة المرسل الافتراضي
echo "postmaster ${MAIL_FROM}" > /etc/postfix/generic
postmap hash:/etc/postfix/generic

# تصحيح الملكية والأذونات
postfix check || true
postfix set-permissions /etc/postfix || true

# تشغيل Postfix في المقدمة (PID 1)
exec postfix start-fg
