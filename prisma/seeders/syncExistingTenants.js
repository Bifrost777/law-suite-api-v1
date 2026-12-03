export async function syncExistingTenantsPermissions(prisma) {
  console.log("🔄 Syncing permissions across all existing organizations...");

  const orgs = await prisma.organization.findMany({
    where: { deletedAt: null },
    include: {
      organizationLicenses: {
        where: { deletedAt: null, status: "active" },
        include: { license: true },
      },
    },
  });

  const summaryRows = [];

  for (const org of orgs) {
    let activeLicenseIds = org.organizationLicenses.map((ol) => ol.licenseId);

    // If an org has no active organizationLicenses, fallback to all active licenses in the database
    if (activeLicenseIds.length === 0) {
      const allActiveLicenses = await prisma.license.findMany({
        where: { deletedAt: null, status: "active" },
        select: { id: true, name: true },
      });
      activeLicenseIds = allActiveLicenses.map((l) => l.id);
    }

    const planNames =
      org.organizationLicenses.length > 0
        ? org.organizationLicenses.map((ol) => ol.license.name).join(", ")
        : "All Active Plans";

    // Retrieve PlanPermissions for these active licenses
    const planPermissions = await prisma.planPermission.findMany({
      where: {
        licenseId: { in: activeLicenseIds },
        deletedAt: null,
      },
      include: { permission: true },
    });

    // Unique admin permissions
    const adminPermissionIds = [
      ...new Set(planPermissions.map((pp) => pp.permissionId)),
    ];

    // Unique client permissions (view-* permissions)
    const clientPermissionIds = [
      ...new Set(
        planPermissions
          .filter((pp) => pp.permission?.slug && /^view[-_]/i.test(pp.permission.slug))
          .map((pp) => pp.permissionId),
      ),
    ];

    // Ensure Admin Role exists
    let adminRole = await prisma.role.findFirst({
      where: { organizationId: org.id, slug: "admin", deletedAt: null },
    });

    if (!adminRole) {
      adminRole = await prisma.role.create({
        data: {
          name: "Admin",
          slug: "admin",
          isGlobal: false,
          organizationId: org.id,
        },
      });
    }

    // Ensure Client Role exists
    let clientRole = await prisma.role.findFirst({
      where: { organizationId: org.id, slug: "client", deletedAt: null },
    });

    if (!clientRole) {
      clientRole = await prisma.role.create({
        data: {
          name: "Client",
          slug: "client",
          isGlobal: false,
          organizationId: org.id,
        },
      });
    }

    // Sync Admin Role Permissions
    if (adminPermissionIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: adminPermissionIds.map((permissionId) => ({
          roleId: adminRole.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }

    // Sync Client Role Permissions
    if (clientPermissionIds.length > 0) {
      await prisma.rolePermission.createMany({
        data: clientPermissionIds.map((permissionId) => ({
          roleId: clientRole.id,
          permissionId,
        })),
        skipDuplicates: true,
      });
    }

    // Count assigned permissions
    const adminPermCount = await prisma.rolePermission.count({
      where: { roleId: adminRole.id },
    });
    const clientPermCount = await prisma.rolePermission.count({
      where: { roleId: clientRole.id },
    });

    summaryRows.push({
      "Org ID": org.id.substring(0, 8) + "...",
      "Organization Name": org.name,
      "Subscribed Plans": planNames,
      "Admin Perms": adminPermCount,
      "Client Perms": clientPermCount,
      "Status": "SYNCED ✅",
    });
  }

  if (summaryRows.length > 0) {
    console.log("\n📊 Permission Sync Summary Table:");
    console.table(summaryRows);
  } else {
    console.log("ℹ️ No existing organizations found to sync.");
  }
}
