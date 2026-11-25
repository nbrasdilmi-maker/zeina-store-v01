/**
 * create-admin.ts — safe first-admin CLI (SEC-002 / D1)
 *
 * Usage (password is read from the environment, never printed):
 *
 *   ADMIN_EMAIL=admin@example.com \
 *   ADMIN_NAME="Store Admin" \
 *   ADMIN_PASSWORD="<strong-unique-password>" \
 *   npx tsx scripts/create-admin.ts
 *
 * Rules:
 * - Refuses to run without a strong password (min 12 chars).
 * - Never prints, logs or stores the plaintext password.
 * - Never updates an existing account (no password reset here).
 * - Idempotent in the safe direction: re-running does not change the password.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function fail(message: string): never {
  console.error(`[create-admin] ${message}`);
  process.exit(1);
}

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const name = (process.env.ADMIN_NAME || "").trim() || "مدير المتجر";
  const password = process.env.ADMIN_PASSWORD || "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("ADMIN_EMAIL غير صالح. مرّر بريداً صحيحاً في المتغير.");
  }
  if (password.length < 12) {
    fail("ADMIN_PASSWORD مطلوب بطول 12 محرفاً على الأقل.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // Do not reset or overwrite anything. Exit 0 so automation is not noisy.
    console.log(
      `[create-admin] الحساب موجود مسبقاً (${email}) — لم يُغيَّر أي شيء.`,
    );
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const admin = await prisma.user.create({
    data: {
      email,
      name,
      password: hashedPassword,
      role: "ADMIN",
      isVerified: true,
      isActive: true,
    },
    select: { id: true, email: true, role: true },
  });

  console.log(
    `[create-admin] تم إنشاء مدير: ${admin.email} (${admin.id}) — كلمة المرور غير مطبوعة.`,
  );
}

main()
  .catch((error) => {
    console.error("[create-admin] فشل:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
