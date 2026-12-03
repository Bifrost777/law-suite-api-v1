const STARTER_PERMISSION_SLUGS = [
  "view-dashboard",
  "view-case",
  "view-case-status",
  "view-document",
  "view-version",
  "view-workflow",
  "view-case-member",
  "view-case-history",
  "view-case-time-entries",
  "view-category-folder",
  "view-category-folder-status",
  "view-hearing",
  "view-task",
  "view-task-category",
  "view-sub-task",
  "view-task-note",
  "view-task-note-comment",
  "view-sub-task-note",
  "view-sub-task-note-comment",
  "view-sub-task-time-entries",
  "view-sub-task-history",
  "view-task-time-entries",
  "view-task-history",
  "view-archived-document",
  "view-expired-document",
  "view-calendar",
  "view-appointment",
  "create-appointment",
  "update-appointment",
  "delete-appointment",
  "reschedule-appointment",
  "decision-appointment",
  "view-client",
  "create-client",
  "update-client",
  "delete-client",
  "view-user",
  "create-user",
  "update-user",
  "delete-user",
  "view-role",
  "create-role",
  "update-role",
  "delete-role",
  "view-time-entries",
  "create-subscription",
  "view-subscription",
  "cancel-subscription",
  "revoke-license",
  "assign-license",
  "view-firm-audit-logs",
  "view-access-history-audit-logs",
  "view-case-milestone",
  "create-case-milestone",
  "update-case-milestone",
  "delete-case-milestone",
  "complete-case-milestone",
  "view-productivity-metrics",
  "view-smtp",
  "create-smtp",
  "update-smtp",
  "delete-smtp",
  "view-notification-templates",
  "manage-notification-templates",
  "view-notification",
  "update-notification",
  "delete-notification",
  "view-user-plan",
  "view-settings",
  "view-company-settings",
  "view-chatbot",
  "manage-chatbot",
  "download-invoice",
  "view-client-activity",
  "manage-client-activity",
  "reorder-case-milestone",
  "reopen-case-milestone",
  "view-employee-audit-logs",
  "manage-productivity-metrics",
  "download-case-report",
  "manage-case-report",
  "view-case-report",
  "view-storage",
  "manage-storage",
];

const PRO_PERMISSION_SLUGS = [
  ...STARTER_PERMISSION_SLUGS,
  "manage-dashboard",
  "create-case",
  "update-case",
  "delete-case",
  "create-document",
  "update-document",
  "delete-document",
  "create-version",
  "restore-version",
  "create-case-member",
  "update-case-member",
  "delete-case-member",
  "create-category-folder",
  "update-category-folder",
  "delete-category-folder",
  "create-hearing",
  "update-hearing",
  "delete-hearing",
  "create-task",
  "update-task",
  "delete-task",
  "create-task-category",
  "update-task-category",
  "delete-task-category",
  "create-sub-task",
  "update-sub-task",
  "delete-sub-task",
  "create-task-note",
  "update-task-note",
  "delete-task-note",
  "create-task-note-comment",
  "update-task-note-comment",
  "delete-task-note-comment",
  "create-sub-task-note",
  "update-sub-task-note",
  "delete-sub-task-note",
  "create-sub-task-note-comment",
  "update-sub-task-note-comment",
  "delete-sub-task-note-comment",
  "create-sub-task-time-entries",
  "update-sub-task-time-entries",
  "delete-sub-task-time-entries",
  "create-task-time-entries",
  "update-task-time-entries",
  "delete-task-time-entries",
  "restore-archived-document",
  "delete-archived-document",
  "restore-expired-document",
  "delete-expired-document",
  "manage-storage",
];

const ULTRA_PERMISSION_SLUGS = [
  ...PRO_PERMISSION_SLUGS,
  // "view-tenant",
  // "view-tenant-subscription-history",
  "update-subscription",
  "delete-subscription",
];

const PLANS = [
  {
    name: "Starter Plan",
    description: "Essential features for small teams",
    monthlyCost: 499,
    yearlyCost: 4999,
    permissionSlugs: STARTER_PERMISSION_SLUGS,
  },
  {
    name: "Pro Plan",
    description: "Advanced features for growing firms",
    monthlyCost: 999,
    yearlyCost: 9999,
    permissionSlugs: PRO_PERMISSION_SLUGS,
  },
  {
    name: "Ultra Plan",
    description: "Full-featured plan for large organizations",
    monthlyCost: 1999,
    yearlyCost: 19999,
    permissionSlugs: ULTRA_PERMISSION_SLUGS,
  },
];

/**
 * Seeds a single plan and links its permissions.
 */
async function seedSinglePlan(prisma, planConfig) {
  const { name, description, monthlyCost, yearlyCost, permissionSlugs } =
    planConfig;

  // 1. Upsert the license
  await prisma.license.upsert({
    where: { name },
    update: {},
    create: { name, description, monthlyCost, yearlyCost },
  });

  const plan = await prisma.license.findUnique({ where: { name } });
  if (!plan) {
    throw new Error(`${name} not found after upsert`);
  }

  // 2. Fetch permissions by slug
  const uniqueSlugs = [...new Set(permissionSlugs)];
  const permissions = await prisma.permission.findMany({
    where: { slug: { in: uniqueSlugs } },
    select: { id: true, slug: true },
  });

  // 3. Validate — ensure all expected permissions exist
  const foundSlugs = permissions.map((p) => p.slug);
  const missingSlugs = uniqueSlugs.filter((slug) => !foundSlugs.includes(slug));

  if (missingSlugs.length > 0) {
    throw new Error(
      `Missing permissions for ${name}: ${missingSlugs.join(", ")}`,
    );
  }

  // 4. Remove old mappings
  await prisma.planPermission.deleteMany({
    where: { licenseId: plan.id },
  });

  // 5. Create new mappings
  await prisma.planPermission.createMany({
    data: permissions.map((p) => ({
      licenseId: plan.id,
      permissionId: p.id,
    })),
    skipDuplicates: true,
  });

  console.log(`${name} seeded with ${permissions.length} permissions`);
  return plan;
}

export async function seedPlans(prisma) {
  const seededPlans = {};

  for (const planConfig of PLANS) {
    const plan = await seedSinglePlan(prisma, planConfig);
    seededPlans[planConfig.name] = plan;
  }

  return {
    starterPlan: seededPlans["Starter Plan"],
    proPlan: seededPlans["Pro Plan"],
    ultraPlan: seededPlans["Ultra Plan"],
  };
}
