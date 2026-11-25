-- إنشاء/ترقية حساب الأدمن بالبريد المطلوب (كلمة المرور: admin123 — تُغيَّر بعد أول دخول)
INSERT INTO users (id, email, name, password, phone, role, "isVerified", "isActive", "createdAt", "updatedAt")
VALUES (
  'zeina-admin-001',
  'nbrasdilmi@gmail.com',
  'مدير زينة',
  '$2b$10$Zgf9CSTtu8j5F8rcyVzPyeupvuu9xfdIl6ZGgdC2yNnrYr2s7E83.',
  '777123456',
  'ADMIN',
  true,
  true,
  NOW(),
  NOW()
)
ON CONFLICT (email) DO UPDATE
SET role = 'ADMIN', "isVerified" = true, "isActive" = true, "updatedAt" = NOW();

SELECT email, name, role, "isVerified", "isActive" FROM users ORDER BY role;
