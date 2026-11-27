# ==========================================================
#  زينة ستور — خدمة البريد الداخلي (Postfix)
#  تعمل داخل السيرفر: تستقبل من المتجر على المنفذ 25
#  وتعيد التوجيه (relay) إلى خدمة البريد المعتمدة (Hostinger Mail أو خدمة خارجية) على المنفذ 587
# ==========================================================
FROM alpine:3.20

RUN apk add --no-cache postfix ca-certificates openssl bash && \
    mkdir -p /etc/postfix && \
    postfix set-permissions /etc/postfix 2>/dev/null || true

COPY main.cf /etc/postfix/main.cf
COPY master.cf /etc/postfix/master.cf
COPY entrypoint.sh /usr/local/bin/mail-entrypoint.sh

RUN chmod +x /usr/local/bin/mail-entrypoint.sh

EXPOSE 25

ENTRYPOINT ["/usr/local/bin/mail-entrypoint.sh"]
