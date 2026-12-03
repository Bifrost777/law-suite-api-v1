import bcrypt from "bcrypt";

export async function seedTestTenant(prisma, plans) {
  await prisma.$transaction(
    async (tx) => {
      let tenant = await tx.tenant.findFirst({
        where: { name: "Test Tenant" },
      });

      if (!tenant) {
        tenant = await tx.tenant.create({
          data: {
            name: "Test Tenant",
            status: "active",
          },
        });
      }

      let org = await tx.organization.findFirst({
        where: { name: "Test Org" },
      });

      if (!org) {
        org = await tx.organization.create({
          data: {
            name: "Test Org",
            tenantId: tenant.id,
            isDraft: false,
          },
        });
      }

      let role = await tx.role.findFirst({
        where: {
          slug: "admin",
          organizationId: org.id,
        },
      });

      if (!role) {
        role = await tx.role.create({
          data: {
            name: "Admin",
            slug: "admin",
            isGlobal: false,
            organizationId: org.id,
          },
        });
      }

      let clientRole = await tx.role.findFirst({
        where: {
          slug: "client",
          organizationId: org.id,
        },
      });

      if (!clientRole) {
        clientRole = await tx.role.create({
          data: {
            name: "Client",
            slug: "client",
            isGlobal: false,
            organizationId: org.id,
          },
        });
      }

      let advocateRole = await tx.role.findFirst({
        where: {
          slug: "advocate",
          organizationId: org.id,
        },
      });

      if (!advocateRole) {
        advocateRole = await tx.role.create({
          data: {
            name: "Advocate",
            slug: "advocate",
            isGlobal: false,
            organizationId: org.id,
          },
        });
      }

      let user = await tx.user.findUnique({
        where: { email: "jeeva6316z@gmail.com" },
      });

      if (!user) {
        const password = await bcrypt.hash("admin123", 10);

        user = await tx.user.create({
          data: {
            fullName: "Tenant Admin",
            firstName: "Tenant",
            lastName: "Admin",
            email: "jeeva6316z@gmail.com",
            userName: "tenantadmin",
            password,
            status: "active",
            emailVerified: true,
            organizationId: org.id,
          },
        });
      }

      // Collect permissions from all plans for the admin, client, and advocate roles
      const allPlanPermissions = [];
      for (const plan of plans) {
        const planPermissions = await tx.planPermission.findMany({
          where: { licenseId: plan.id },
          include: { permission: true },
        });
        allPlanPermissions.push(...planPermissions);
      }

      // Admin -> All permissions available in purchased plans
      const adminPermissionIds = [
        ...new Set(allPlanPermissions.map((pp) => pp.permissionId)),
      ];

      if (adminPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: adminPermissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Client -> Only view permissions available in purchased plans
      const clientPermissionIds = [
        ...new Set(
          allPlanPermissions
            .filter(
              (pp) =>
                pp.permission?.slug && /^view[-_]/i.test(pp.permission.slug),
            )
            .map((pp) => pp.permissionId),
        ),
      ];

      if (clientPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: clientPermissionIds.map((permissionId) => ({
            roleId: clientRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Advocate -> Standard operational permissions (excluding admin/system/billing/audit-logs)
      const excludedAdvocatePatterns = [
        /user/,
        /role/,
        /tenant/,
        /plan/,
        /tax/,
        /subscription/,
        /settings/,
        /smtp/,
        /storage/,
        /license/,
        /audit-logs/,
        /transaction/,
        /reconciliation/,
        /revenue-report/,
        /invoice/,
      ];

      const advocatePermissionIds = [
        ...new Set(
          allPlanPermissions
            .filter(
              (pp) =>
                pp.permission?.slug &&
                !excludedAdvocatePatterns.some((pattern) =>
                  pattern.test(pp.permission.slug),
                ),
            )
            .map((pp) => pp.permissionId),
        ),
      ];

      if (advocatePermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: advocatePermissionIds.map((permissionId) => ({
            roleId: advocateRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      const existingRoleUser = await tx.roleUser.findFirst({
        where: { userId: user.id, roleId: role.id },
      });

      if (!existingRoleUser) {
        await tx.roleUser.create({
          data: {
            userId: user.id,
            roleId: role.id,
          },
        });
      }

      // Create orgLicense, subscription, payment, and history per plan
      const createdSubscriptions = [];

      for (const plan of plans) {
        let orgLicense = await tx.organizationLicense.findFirst({
          where: { organizationId: org.id, licenseId: plan.id },
        });

        if (!orgLicense) {
          const endDate = new Date();
          endDate.setDate(endDate.getDate() + 30);

          orgLicense = await tx.organizationLicense.create({
            data: {
              organizationId: org.id,
              licenseId: plan.id,
              totalLicenses: 4,
              availableLicenses: 4,
              startDate: new Date(),
              endDate: endDate,
            },
          });
        }

        let subscription = await tx.subscription.findFirst({
          where: { organizationId: org.id, licenseId: plan.id },
        });

        if (!subscription) {
          const endDate = new Date();
          endDate.setDate(endDate.getDate() + 30); // Monthly billing cycle for test data

          subscription = await tx.subscription.create({
            data: {
              status: "active",
              startDate: new Date(),
              endDate: endDate,
              licenseId: plan.id,
              organizationId: org.id,
              organizationLicenseId: orgLicense.id,
            },
          });
        }

        createdSubscriptions.push({ subscription, plan });

        const txnId = `TXN_TEST_${plan.name.replace(/\s+/g, "_").toUpperCase()}`;
        let payment = await tx.payment.findFirst({
          where: { transactionId: txnId },
        });

        const amount = Number(plan.monthlyCost);
        const taxAmount = Math.round(amount * 0.18 * 100) / 100;
        const totalAmount = Math.round((amount + taxAmount) * 100) / 100;

        if (!payment) {
          payment = await tx.payment.create({
            data: {
              paymentDate: new Date(),
              amount,
              taxRate: 18,
              taxAmount,
              totalAmount,
              paymentMethod: "upi",
              status: "completed",
              transactionId: txnId,
              organizationId: org.id,
              subscriptionId: subscription.id,
            },
          });
        }

        if (!payment.invoiceId) {
          const invNumber = `INV-${new Date().getFullYear()}-TEST-${plan.name.replace(/\s+/g, "").toUpperCase()}`;
          let invoice = await tx.invoice.findFirst({
            where: { invoiceNumber: invNumber },
          });

          if (!invoice) {
            invoice = await tx.invoice.create({
              data: {
                invoiceNumber: invNumber,
                organizationId: org.id,
                subscriptionId: subscription.id,
                paymentId: payment.id,
                billingName: org.name,
                amount,
                taxRate: 18,
                taxAmount,
                totalAmount,
                status: "paid",
                issuedAt: new Date(),
              },
            });

            await tx.invoiceItem.create({
              data: {
                invoiceId: invoice.id,
                description: `${plan.name} - Monthly Subscription`,
                quantity: 1,
                unitPrice: amount,
                taxRate: 18,
                taxAmount,
                totalAmount,
              },
            });
          }

          payment = await tx.payment.update({
            where: { id: payment.id },
            data: {
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
            },
          });
        }

        const existingLicenseHistory = await tx.licenseHistory.findFirst({
          where: {
            userId: user.id,
            organizationId: org.id,
            licenseId: plan.id,
          },
        });

        if (!existingLicenseHistory) {
          await tx.licenseHistory.create({
            data: {
              userId: user.id,
              organizationId: org.id,
              licenseId: plan.id,
              subscriptionId: subscription.id,
              organizationLicenseId: orgLicense.id,
            },
          });
        }

        const existingPaymentHistory = await tx.paymentHistory.findFirst({
          where: { organizationId: org.id, subscriptionId: subscription.id },
        });

        if (!existingPaymentHistory) {
          await tx.paymentHistory.create({
            data: {
              organizationId: org.id,
              subscriptionId: subscription.id,
            },
          });
        }
      }

      // Assign highest-tier subscription to Tenant Admin if not assigned yet
      if (!user.subscriptionId && createdSubscriptions.length > 0) {
        const sortedSubs = createdSubscriptions.sort((a, b) => {
          const costA = Number(a.plan.yearlyCost || a.plan.monthlyCost || 0);
          const costB = Number(b.plan.yearlyCost || b.plan.monthlyCost || 0);
          return costB - costA;
        });

        const highestTier = sortedSubs[0];

        await tx.user.update({
          where: { id: user.id },
          data: { subscriptionId: highestTier.subscription.id },
        });

        await tx.organizationLicense.updateMany({
          where: {
            organizationId: org.id,
            licenseId: highestTier.plan.id,
          },
          data: {
            availableLicenses: { decrement: 1 },
          },
        });
      }

      // Create 2 test member users (unlicensed) to test assign-license/release-license easily

      const testMembers = [
        {
          email: "user1@test.com",
          userName: "user1",
          fullName: "Test User One",
          firstName: "Test",
          lastName: "User One",
        },
        {
          email: "user2@test.com",
          userName: "user2",
          fullName: "Test User Two",
          firstName: "Test",
          lastName: "User Two",
        },
      ];

      for (const memberData of testMembers) {
        let memberUser = await tx.user.findUnique({
          where: { email: memberData.email },
        });

        if (!memberUser) {
          const memberPassword = await bcrypt.hash("user1234", 10);
          memberUser = await tx.user.create({
            data: {
              fullName: memberData.fullName,
              firstName: memberData.firstName,
              lastName: memberData.lastName,
              email: memberData.email,
              userName: memberData.userName,
              password: memberPassword,
              status: "active",
              emailVerified: true,
              organizationId: org.id,
              subscriptionId: null, // Unlicensed initially
            },
          });

          await tx.roleUser.create({
            data: {
              userId: memberUser.id,
              roleId: advocateRole.id,
            },
          });
        }
      }
    },
    {
      maxWait: 120000,
      timeout: 120000,
    },
  );
}
