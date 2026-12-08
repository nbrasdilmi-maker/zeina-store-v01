#!/bin/sh
# ZS-06: إنشاء دور التطبيق (zeina_app) بكلمة مرور من البيئة — لا نص ثابت في الكود.
# يُنفَّذ تلقائياً فقط عند إنشاء قاعدة جديدة فارغة (docker-entrypoint-initdb.d).
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v app_pw="$POSTGRES_APP_PASSWORD" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zeina_app') THEN
    EXECUTE format('CREATE ROLE zeina_app LOGIN PASSWORD %L', :'app_pw');
  END IF;
END
$$;
SELECT format('GRANT CONNECT ON DATABASE %I TO zeina_app', current_database()) \gexec
GRANT USAGE ON SCHEMA public TO zeina_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zeina_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO zeina_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zeina_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO zeina_app;
REVOKE CREATE ON SCHEMA public FROM zeina_app;
SQL
