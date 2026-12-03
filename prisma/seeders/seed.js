import { PrismaClient } from "@prisma/client";
import { seedPermissions } from "./permissions.js";
import { seedPlans } from "./plans.js";
import { seedTax } from "./tax.js";
import { seedSuperAdmin } from "./superAdmin.js";
import { seedTestTenant } from "./testTenant.js";
import { syncExistingTenantsPermissions } from "./syncExistingTenants.js";
const prisma = new PrismaClient();

async function main() {
  try {
    console.log("🌱 Seeding started...");
    const permissions = await seedPermissions(prisma);
    const plans = await seedPlans(prisma, permissions);
    await seedTax(prisma);

    await seedSuperAdmin(prisma, permissions);
    await seedTestTenant(prisma, [plans.starterPlan, plans.proPlan]);

    await syncExistingTenantsPermissions(prisma);

    console.log("✅ Seeding completed");
  } catch (err) {
    console.error("❌ Seeder failed:", err);
  } finally {
    await prisma.$disconnect();
  }
}

main();
