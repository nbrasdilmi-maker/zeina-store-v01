import { PrismaClient } from "@prisma/client";
import { PERMISSION_KEYS, parsePermissions } from "../src/lib/permissions";

/**
 * الأدوار الوظيفية الأولية — قوالب صلاحيات قابلة للتعديل من الإدارة.
 * لا تمنح أي مستخدم تلقائياً؛ مجرد قوالب جاهزة للربط.
 */
export const FUNCTIONAL_ROLES: Array<{
  name: string;
  nameAr: string;
  description: string;
  permissions: string[];
}> = [
  {
    name: "orders_supervisor",
    nameAr: "مشرف الطلبات",
    description: "استقبال الطلبات ومعالجة الدفع وتحويلها للكباتن.",
    permissions: [
      "viewOrders",
      "receiveOrders",
      "manageOrders",
      "confirmPayments",
      "transferOrders",
      "viewCaptains",
    ],
  },
  {
    name: "products_supervisor",
    nameAr: "مشرف المنتجات",
    description: "إدارة المنتجات والتصنيفات والمحافظات ورسوم التوصيل.",
    permissions: [
      "viewProducts",
      "manageProducts",
      "manageCategories",
      "manageGovernorates",
    ],
  },
  {
    name: "users_supervisor",
    nameAr: "مشرف المستخدمين",
    description: "عرض المستخدمين وإنشائهم وتعديلهم وإدارة التجار.",
    permissions: ["viewUsers", "manageUsers", "createUsers", "manageMerchants"],
  },
  {
    name: "store_supervisor",
    nameAr: "مشرف المتجر",
    description: "إدارة الواجهة والإعلانات والتخزين والتقارير.",
    permissions: [
      "manageBanners",
      "manageAds",
      "manageNewsTicker",
      "manageStorage",
      "viewReports",
    ],
  },
];

export async function seedFunctionalRoles(prisma: PrismaClient) {
  const validKeys = new Set(PERMISSION_KEYS);

  for (const roleData of FUNCTIONAL_ROLES) {
    const invalid = roleData.permissions.filter((key) => !validKeys.has(key));
    if (invalid.length > 0) {
      throw new Error(
        `صلاحيات غير معروفة في الدور ${roleData.nameAr}: ${invalid.join(", ")}`,
      );
    }

    let role = await prisma.functionalRole.findFirst({
      where: { name: roleData.name },
    });

    if (!role) {
      role = await prisma.functionalRole.create({
        data: {
          name: roleData.name,
          nameAr: roleData.nameAr,
          description: roleData.description,
        },
      });
      console.log(`✓ دور وظيفي جديد: ${role.nameAr}`);
    } else {
      console.log(`• الدور موجود بالفعل: ${role.nameAr}`);
    }

    for (const permissionKey of roleData.permissions) {
      await prisma.functionalRolePermission.upsert({
        where: {
          functionalRoleId_permissionKey: {
            functionalRoleId: role.id,
            permissionKey,
          },
        },
        update: {},
        create: { functionalRoleId: role.id, permissionKey },
      });
    }
  }

  console.log("✓ الأدوار الوظيفية جاهزة");
}

/**
 * فحص قراءة فقط: هل توجد صلاحيات قديمة في User.permissions
 * تتكرر داخل قوالب الأدوار الوظيفية؟ لا يعدّل أي بيانات.
 */
export async function auditLegacyPermissionOverlap(prisma: PrismaClient) {
  const users = await prisma.user.findMany({
    where: { permissions: { not: null } },
    select: { id: true, name: true, email: true, permissions: true },
  });

  const templateKeys = new Set(
    FUNCTIONAL_ROLES.flatMap((role) => role.permissions),
  );

  const overlaps = users
    .map((user) => {
      const legacy = parsePermissions(user.permissions);
      const shared = legacy.filter((key) => templateKeys.has(key));
      return { user, legacy, shared };
    })
    .filter((entry) => entry.shared.length > 0);

  console.log(
    `• فحص التكرار: ${users.length} مستخدم لديه صلاحيات قديمة، ${overlaps.length} منهم يتشارك صلاحيات مع القوالب.`,
  );
  for (const entry of overlaps) {
    console.log(
      `  - ${entry.user.email}: ${entry.shared.join(", ")}`,
    );
  }

  return overlaps;
}

// التشغيل المباشر: npx tsx prisma/seed-functional-roles.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  seedFunctionalRoles(prisma)
    .catch((error) => {
      console.error("Seed functional roles failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
