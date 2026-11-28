-- إزالة نظام الأدوار الوظيفية القديم بالكامل.
-- انتقلت الصلاحيات إلى حقل User.permissions المشفّر (enc2:).
-- الترتيب من الابن إلى الأب لتجنب قيود المفاتيح الخارجية.

DROP TABLE IF EXISTS "user_permission_overrides";
DROP TABLE IF EXISTS "user_functional_roles";
DROP TABLE IF EXISTS "functional_role_permissions";
DROP TABLE IF EXISTS "functional_roles";
