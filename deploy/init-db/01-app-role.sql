-- SEC-GUIDE 2: مبدأ أقل الصلاحيات — دور التطبيق لا يملك DDL ولا superuser.
-- يُنفَّذ تلقائياً على قاعدة جديدة فقط (docker-entrypoint-initdb.d).
-- غيّر كلمة المرور هنا وفي POSTGRES_APP_PASSWORD قبل الإنتاج.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zeina_app') THEN
    CREATE ROLE zeina_app LOGIN PASSWORD 'zeina_dev_password';
  END IF;
END
$$;
GRANT CONNECT ON DATABASE zeina TO zeina_app;
GRANT USAGE ON SCHEMA public TO zeina_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zeina_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zeina_app;
REVOKE CREATE ON SCHEMA public FROM zeina_app;
