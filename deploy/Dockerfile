# syntax=docker/dockerfile:1
# ==========================================================
#  زينة ستور — صورة المتجر (Next.js + Socket.io + PM2)
#  نفس الصورة تُبنى على جهازك وعلى سيرفر الإنتاج
# ==========================================================
ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS base
ENV TZ=Asia/Aden
# openssl: مطلوب لـ Prisma   |  libc6-compat: مطلوب لـ sharp
RUN apk add --no-cache openssl libc6-compat tzdata curl
WORKDIR /app

# ---------- 1) التبعيات ----------
# ملاحظة: قفل الحزم مُزامَن مع package.json — npm ci يضمن نسخاً ثابتة قابلة للتكرار (ZS-10)
FROM base AS deps
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline --fetch-retries=5 \
    && npm cache verify

# ---------- 2) البناء ----------
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* تُدمج في حزمة المتصفح وقت next build — تُمرَّر كـ build arg.
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY=""
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY
ARG NEXT_PUBLIC_SITE_URL=""
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# ضمان وجود مجلدي public حتى لو كانا فارغين في المستودع (ZS-07)
RUN mkdir -p /app/public /app/public/products
# رابط وهمية للبناء فقط (المigrations والبذور تعمل وقت التشغيل)
ENV DATABASE_URL="postgresql://build:build@db:5432/build?schema=public"
RUN npx prisma generate && npx next build

# ---------- 3) التشغيل ----------
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PM2_HOME=/home/node/.pm2
WORKDIR /app

RUN npm i -g pm2@5 \
    && mkdir -p /home/node/.pm2 /app/logs /app/backups /app/public/products /opt/seed-media \
    && chown -R node:node /app /home/node/.pm2 /opt/seed-media

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/public/products /opt/seed-media/products
COPY --from=builder --chown=node:node /app/prisma ./prisma
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/next.config.ts ./next.config.ts
COPY --from=builder --chown=node:node /app/tsconfig.json ./tsconfig.json
COPY --from=builder --chown=node:node /app/postcss.config.mjs ./postcss.config.mjs
COPY --from=builder --chown=node:node /app/tailwind.config.ts ./tailwind.config.ts

COPY --chown=node:node deploy/ecosystem.config.cjs ./ecosystem.config.cjs
COPY --chown=node:node deploy/realtime-server.mjs ./realtime-server.mjs
COPY --chown=node:node deploy/scripts/entrypoint.sh /usr/local/bin/entrypoint.sh
COPY --chown=node:node deploy/scripts/start-app.cjs ./scripts/start-app.cjs
COPY --chown=node:node deploy/scripts/cleanup-uploads.mjs ./scripts/cleanup-uploads.mjs
COPY --chown=node:node deploy/scripts/health-alert.mjs ./deploy/scripts/health-alert.mjs
RUN chmod +x /usr/local/bin/entrypoint.sh /app/scripts/start-app.cjs

USER node
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
