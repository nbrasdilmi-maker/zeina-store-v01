-- ==========================================================
--  زينة ستور — ألوان/مقاسات المنتجات من نص إلى Json حقيقي (L3)
--  تحويل آمن صفًا صفًا: نص JSON صالح يُحوَّل كما هو، وأي نص آخر
--  يُحفظ كقيمة Json نصية (لا يُفقد شيء ولا تفشل الـmigration).
-- ==========================================================

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT "id", "colors", "sizes" FROM "products" LOOP
    IF r."colors" IS NOT NULL AND btrim(r."colors") <> '' THEN
      BEGIN
        UPDATE "products" SET "colors" = (r."colors"::jsonb)::text WHERE "id" = r."id";
      EXCEPTION WHEN others THEN
        UPDATE "products" SET "colors" = to_jsonb(r."colors")::text WHERE "id" = r."id";
      END;
    END IF;

    IF r."sizes" IS NOT NULL AND btrim(r."sizes") <> '' THEN
      BEGIN
        UPDATE "products" SET "sizes" = (r."sizes"::jsonb)::text WHERE "id" = r."id";
      EXCEPTION WHEN others THEN
        UPDATE "products" SET "sizes" = to_jsonb(r."sizes")::text WHERE "id" = r."id";
      END;
    END IF;
  END LOOP;
END $$;

ALTER TABLE "products"
  ALTER COLUMN "colors" TYPE JSONB
  USING (CASE WHEN "colors" IS NULL OR btrim("colors") = '' THEN NULL ELSE "colors"::jsonb END),
  ALTER COLUMN "sizes" TYPE JSONB
  USING (CASE WHEN "sizes" IS NULL OR btrim("sizes") = '' THEN NULL ELSE "sizes"::jsonb END);
