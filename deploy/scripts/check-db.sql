-- فحص سريع بعد إعادة بناء القاعدة
SELECT
  (SELECT count(*) FROM categories WHERE "parentId" IS NULL) AS tops,
  (SELECT count(*) FROM categories WHERE "parentId" IS NOT NULL) AS subs,
  (SELECT count(*) FROM products) AS products,
  (SELECT count(*) FROM users) AS users,
  (SELECT count(*) FROM information_schema.columns WHERE column_name = 'demoSessionId') AS demo_cols,
  (SELECT count(*) FROM pg_tables WHERE tablename = 'demo_sessions') AS demo_table;

SELECT email, role FROM users ORDER BY role, email;
