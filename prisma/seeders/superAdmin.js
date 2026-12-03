import bcrypt from "bcrypt";
import dotenv from "dotenv";

dotenv.config({ path: `.env.${process.env.NODE_ENV || "development"}` });
dotenv.config();

export const SUPER_ADMIN_PERMISSIONS = [
  "view-tenant",
  "create-tenant",
  "update-tenant",
  "delete-tenant",
  "view-tenant-subscription-history",
  "view-plan",
  "create-plan",
  "update-plan",
  "delete-plan",
  "view-tax",
  "create-tax",
  "update-tax",
  "delete-tax",
  "view-subscription",
  "create-subscription",
  "update-subscription",
  "delete-subscription",
  "view-dashboard",
  "manage-dashboard",
  "view-platform-audit-logs",

  "view-chatbot",
  "manage-chatbot",
  "view-revenue-report",
  "manage-revenue-report",

  "view-reconciliations",
  "manage-reconciliations",
  "download-reconciliations",

  "manage-transactions",
  "view-transactions",
  "download-transactions",

  "view-notification",
  "update-notification",

  "view-settings",
  "view-company-settings",
  "manage-company-settings",
  

];

export async function seedSuperAdmin(prisma, permissions) {
  const email = process.env.SUPERADMIN_EMAIL || "superadmin@system.com";
  const userName = process.env.SUPERADMIN_USERNAME || "superAdmin";
  const rawPassword = process.env.SUPERADMIN_PASSWORD || "superAdmin123";
  const fullName = process.env.SUPERADMIN_FULL_NAME || "default super admin";

  await prisma.$transaction(async (tx) => {
    let role = await tx.role.findFirst({
      where: {
        slug: "super-admin",
        isGlobal: true,
        organizationId: null,
      },
    });

    if (!role) {
      role = await tx.role.create({
        data: {
          name: "super admin",
          slug: "super-admin",
          isGlobal: true,
        },
      });
    }

    let user = await tx.user.findUnique({
      where: { email },
    });

    if (!user) {
      const password = await bcrypt.hash(rawPassword, 10);

      user = await tx.user.create({
        data: {
          fullName,
          email,
          userName,
          password,
          status: "active",
          organizationId: null,
          isGlobal: true,
        },
      });
    }

    // Filter permissions to include only designated super admin permissions
    const superAdminPerms = permissions.filter((p) =>
      SUPER_ADMIN_PERMISSIONS.includes(p.slug),
    );

    await tx.rolePermission.createMany({
      data: superAdminPerms.map((p) => ({
        roleId: role.id,
        permissionId: p.id,
      })),
      skipDuplicates: true,
    });

    // Assign role
    await tx.roleUser.upsert({
      where: {
        userId_roleId: {
          userId: user.id,
          roleId: role.id,
        },
      },
      update: {},
      create: {
        userId: user.id,
        roleId: role.id,
      },
    });
  });
}
