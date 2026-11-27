-- Add explicit preparation assignment metadata to orders.

ALTER TABLE "orders" ADD COLUMN "assignedToAgentById" TEXT;
ALTER TABLE "orders" ADD COLUMN "assignedToAgentAt" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN "preparedById" TEXT;
ALTER TABLE "orders" ADD COLUMN "preparedAt" TIMESTAMP(3);

CREATE INDEX "orders_assignedToAgentById_idx" ON "orders"("assignedToAgentById");
CREATE INDEX "orders_preparedById_idx" ON "orders"("preparedById");

ALTER TABLE "orders" ADD CONSTRAINT "orders_assignedToAgentById_fkey" FOREIGN KEY ("assignedToAgentById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
