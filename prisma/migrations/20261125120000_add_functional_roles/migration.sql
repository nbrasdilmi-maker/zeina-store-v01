-- CreateTable
CREATE TABLE "functional_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "functional_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "functional_role_permissions" (
    "id" TEXT NOT NULL,
    "functionalRoleId" TEXT NOT NULL,
    "permissionKey" TEXT NOT NULL,

    CONSTRAINT "functional_role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_functional_roles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "functionalRoleId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT,

    CONSTRAINT "user_functional_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_permission_overrides" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "permissionKey" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "functional_role_permissions_functionalRoleId_permissionKey_key" ON "functional_role_permissions"("functionalRoleId", "permissionKey");

-- CreateIndex
CREATE UNIQUE INDEX "user_functional_roles_userId_key" ON "user_functional_roles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_permission_overrides_userId_permissionKey_key" ON "user_permission_overrides"("userId", "permissionKey");

-- AddForeignKey
ALTER TABLE "functional_role_permissions" ADD CONSTRAINT "functional_role_permissions_functionalRoleId_fkey" FOREIGN KEY ("functionalRoleId") REFERENCES "functional_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_functional_roles" ADD CONSTRAINT "user_functional_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_functional_roles" ADD CONSTRAINT "user_functional_roles_functionalRoleId_fkey" FOREIGN KEY ("functionalRoleId") REFERENCES "functional_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_permission_overrides" ADD CONSTRAINT "user_permission_overrides_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
