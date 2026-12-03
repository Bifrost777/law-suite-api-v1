import prisma from "../config/prismaClient.js";
import bcrypt from "bcrypt";
import redisService from "../services/redis.service.js";
import { createOrder } from "../services/razorpay.service.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { sendOtpMail } from "../services/otpService.js";
import { generateOtp } from "../utils/otpUtils.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getOrganizationId, getUserId, getRole } from "../utils/helper.js";


export const initiateRegistrationRepo = async (context) => {
  const {
    firstName,
    lastName,
    tenantName,
    userName,
    phone,
    email,
    password,
    plan,
    address,
    city,
    district,
    state,
    country,
    pinCode,
    domain,
  } = context.req.body;

  try {
    const normalizedEmail = email.toLowerCase();
    const isExistingTenant = await prisma.tenant.findFirst({
      where: {
        name: tenantName,
      },
    });

    if (isExistingTenant) {
      throw {
        status: HTTP_CONFLICT,
        message: "Tenant name already exists.",
      };
    }

    const isExistingUser = await prisma.user.findFirst({
      where: {
        OR: [{ userName }, { email: normalizedEmail }, { phone }],
      },
    });

    if (isExistingUser) {
      if (isExistingUser.userName === userName) {
        throw {
          status: HTTP_CONFLICT,
          message: "Username already exists.",
        };
      }

      if (isExistingUser.email === normalizedEmail) {
        throw {
          status: HTTP_CONFLICT,
          message: "Email already exists.",
        };
      }

      if (isExistingUser.phone === phone) {
        throw {
          status: HTTP_CONFLICT,
          message: "Phone already exists.",
        };
      }
    }

    const normalizedPlan = plan.map((item) => ({
      license_id: item.licenseId,
      number_of_licenses: item.numberOfLicenses,
      period: item.period,
    }));

    const licenseIds = normalizedPlan.map((item) => item.license_id);

    const existingLicenses = await prisma.license.findMany({
      where: {
        id: {
          in: licenseIds,
        },
      },
    });

    if (existingLicenses.length !== licenseIds.length) {
      const foundIds = existingLicenses.map((license) => license.id);

      const missingIds = licenseIds.filter((id) => !foundIds.includes(id));

      throw {
        status: HTTP_NOT_FOUND,
        message: `License(s) not found: ${missingIds.join(", ")}`,
      };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const otp = generateOtp();
    const hashedOtp = await bcrypt.hash(otp, 10);

    await redisService.set(
      `registration:${normalizedEmail}`,
      JSON.stringify({
        firstName,
        lastName,
        tenantName,
        phone,
        email: normalizedEmail,
        userName,
        password: hashedPassword,
        plan: normalizedPlan,
        address,
        city,
        district,
        state,
        country,
        pinCode,
        domain,
        otp: hashedOtp,
        isVerified: false,
      }),
      600,
    );

    const fullName = `${firstName} ${lastName}`;

    await sendOtpMail({
      to: normalizedEmail,
      otp,
      name: fullName,
    });

    return {
      first_name: firstName,
      last_name: lastName,
      tenant_name: tenantName,
      user_name: userName,
      phone,
      email: normalizedEmail,
      plan: normalizedPlan,
      address,
      city,
      district,
      state,
      country,
      pin_code: pinCode,
      domain,
      is_verified: false,
    };
  } catch (e) {
    console.error(e);
    throw e;
  }
};
export const resendRegistrationOtpRepo = async (context) => {
  const { email } = context.req.body;

  try {
    const normalizedEmail = email.toLowerCase();

    const redisKey = `registration:${normalizedEmail}`;
    const storedData = await redisService.get(redisKey);

    const parsedData = storedData ? JSON.parse(storedData) : null;

    if (!parsedData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Registration session expired. Please register again.",
      };
    }
    if (parsedData.isVerified === true) {
      throw {
        status: HTTP_CONFLICT,
        message: "Registration has already been verified.",
      };
    }

    // Generate new OTP
    const otp = generateOtp();

    // Hash new OTP before storing
    const hashedOtp = await bcrypt.hash(otp, 10);

    // Replace old OTP
    parsedData.otp = hashedOtp;

    // Reset registration session TTL to 10 minutes
    await redisService.set(redisKey, JSON.stringify(parsedData), 600);

    // Send new OTP
    const fullName = `${parsedData.firstName} ${parsedData.lastName}`;

    await sendOtpMail({
      to: normalizedEmail,
      otp,
      name: fullName,
    });

    return;
  } catch (e) {
    console.error("Error resending registration OTP:", e);
    throw e;
  }
};
export const registerTenantRepo = async (context) => {
  const { email, otp } = context.req.body;

  try {
    const formattedEmail = email.toLowerCase();

    // Get registration data from Redis
    const storedData = await redisService.get(`registration:${formattedEmail}`);

    const parsedData = storedData ? JSON.parse(storedData) : null;

    if (!parsedData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "OTP expired or not found. Please register again.",
      };
    }
    if (parsedData.isVerified === true) {
      throw {
        status: HTTP_CONFLICT,
        message: "Registration has already been verified.",
      };
    }
    if (!parsedData.otp) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "OTP expired or not found. Please register again.",
      };
    }

    // Verify OTP
    const isValid = await bcrypt.compare(otp, parsedData.otp);

    if (!isValid) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid OTP.",
      };
    }

    /*
     * ----------------------------------------
     * Get selected license IDs
     * ----------------------------------------
     */
    const licenseIds = parsedData.plan.map((item) => item.license_id);

    /*
     * ----------------------------------------
     * Fetch selected licenses
     * ----------------------------------------
     */
    const licenses = await prisma.license.findMany({
      where: {
        id: {
          in: licenseIds,
        },
        deletedAt: null,
      },
    });

    /*
     * ----------------------------------------
     * Validate licenses
     * ----------------------------------------
     */
    if (licenses.length !== licenseIds.length) {
      const foundIds = licenses.map((license) => license.id);

      const missingIds = licenseIds.filter((id) => !foundIds.includes(id));

      throw {
        status: HTTP_NOT_FOUND,
        message: `License(s) not found: ${missingIds.join(", ")}`,
      };
    }

    /*
     * ----------------------------------------
     * Calculate plan amount
     * ----------------------------------------
     */
    let subtotal = 0;

    const planDetails = parsedData.plan.map((planItem) => {
      const license = licenses.find((item) => item.id === planItem.license_id);

      if (!license) {
        throw {
          status: HTTP_NOT_FOUND,
          message: `License ${planItem.license_id} not found.`,
        };
      }

      const numberOfLicenses = planItem.number_of_licenses;

      /*
       * Select price based on period
       */
      const unitPrice =
        planItem.period === "yearly"
          ? Number(license.yearlyCost)
          : Number(license.monthlyCost);

      /*
       * License price × number of licenses
       */
      const planAmount = unitPrice * numberOfLicenses;

      subtotal += planAmount;

      return {
        license_id: license.id,
        license_name: license.name,
        license_description: license.description,

        number_of_licenses: numberOfLicenses,

        period: planItem.period,

        monthly_cost: Number(license.monthlyCost),
        yearly_cost: Number(license.yearlyCost),

        unit_price: unitPrice,
        total_amount: Number(planAmount.toFixed(2)),

        status: license.status,
      };
    });

    /*
     * ----------------------------------------
     * Get GST from Tax table
     * ----------------------------------------
     *
     * If GST is not configured in DB,
     * fallback to 18%.
     */
    const tax = await prisma.tax.findFirst({
      where: {
        type: "GST",
        deletedAt: null,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const gstPercentage = tax?.rate ?? 18;

    /*
     * ----------------------------------------
     * GST calculation
     * ----------------------------------------
     */
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));

    /*
     * ----------------------------------------
     * Final amount
     * ----------------------------------------
     */
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    /*
     * ----------------------------------------
     * Mark registration as verified
     * ----------------------------------------
     */
    parsedData.isVerified = true;

    delete parsedData.otp;

    /*
     * Keep verified registration data
     * in Redis for 1 hour
     */
    await redisService.set(
      `registration:${formattedEmail}`,
      JSON.stringify(parsedData),
      3600,
    );

    /*
     * ----------------------------------------
     * Return registration details
     * ----------------------------------------
     */
    return {
      first_name: parsedData.firstName,
      last_name: parsedData.lastName,
      tenant_name: parsedData.tenantName,
      user_name: parsedData.userName,
      phone: parsedData.phone,
      email: parsedData.email,
      address: parsedData.address,
      city: parsedData.city,
      district: parsedData.district,
      state: parsedData.state,
      country: parsedData.country,
      pin_code: parsedData.pinCode,
      domain: parsedData.domain,
      subtotal: Number(subtotal.toFixed(2)),
      is_verified: true,
      plan: planDetails,
      total_amount: totalAmount,
      tax: {
        id: tax?.id || null,
        type: tax?.type || "GST",
        rate: gstPercentage,
        amount: gstAmount,
      },
    };
  } catch (e) {
    console.error(e);
    throw e;
  }
};

export const getTenantsRepo = async (context) => {
  try {
    const { req } = context;
    let { sort, search, status } = req.query || {};
    const page = parseInt(req.query?.page, 10) || 1;
    const size = parseInt(req.query?.size, 10) || 10;
    const skip = (page - 1) * size;

    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = await getUserId(req.headers);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      if (sort) params.set("sort", sort);
      if (status) params.set("status", status);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      tenantName: "TENANT NAME",
      description: "DESCRIPTION",
      status: "STATUS",
      firstName: "FIRST NAME",
      lastName: "LAST NAME",
      userName: "USERNAME",
      email: "EMAIL",
      phone: "PHONE",
      email_verified: "EMAIL VERIFIED",
      phone_verified: "PHONE VERIFIED",
      address: "ADDRESS",
      city: "CITY",
      district: "DISTRICT",
      state: "STATE",
      country: "COUNTRY",
      pinCode: "PIN CODE",
      domain: "DOMAIN",
      plan: "PLAN",
      period: "PERIOD",
      createdAt: "CREATED AT",
      updatedAt: "UPDATED AT",
      // tenant: "TENANT",
      // organization: "ORGANIZATION",
      // admin_user: "ADMIN USER",
    };

    // --- CASE 1: ORG ADMIN (organizationId present in headers) ---
    if (organizationId) {
      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        include: {
          tenant: true,
          users: {
            include: {
              roleUsers: {
                include: {
                  role: true,
                },
              },
            },
          },
          subscriptions: {
            where: { deletedAt: null },
            include: {
              license: true,
            },
          },
          organizationLicenses: {
            include: {
              license: true,
            },
          },
        },
      });

      if (!organization) {
        return {
          pagination: {
            current_page: page,
            per_page: size,
            total: 0,
            last_page: 1,
            next_page_url: null,
            prev_page_url: null,
          },
          items: [],
          columns,
        };
      }

      const adminUser =
        (currentUserId &&
          organization.users.find((u) => u.id === currentUserId)) ||
        organization.users.find((u) =>
          u.roleUsers.some((ru) => ru.role.slug === "admin"),
        ) ||
        organization.users[0] ||
        null;

      const activeSubscription =
        (organization.subscriptions || [])
          .filter((sub) => sub.status === "active" && !sub.deletedAt)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] ||
        null;

      const period = activeSubscription ? activeSubscription.period : null;

      const planDetails = organization.organizationLicenses.map((ol) => {
        const subForLicense = (organization.subscriptions || [])
          .filter((sub) => sub.licenseId === ol.licenseId && !sub.deletedAt)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

        return {
          licenseId: ol.licenseId,
          licenseName: ol.license?.name || null,
          numberOfLicenses: ol.totalLicenses,
          availableLicenses: ol.availableLicenses,
          status: ol.status,
          period: subForLicense?.period || period || null,
          startDate: ol.startDate,
          endDate: ol.endDate,
        };
      });

      const singleTenantRecord = {
        id: organization.tenant?.id || organization.tenantId,
        tenantName: organization.tenant?.name || organization.name,
        description:
          organization.tenant?.description || organization.description || null,
        status: organization.tenant?.status || organization.status,
        firstName: adminUser?.firstName || null,
        lastName: adminUser?.lastName || null,
        userName: adminUser?.userName || null,
        email: adminUser?.email || null,
        phone: adminUser?.phone || null,
        email_verified: adminUser?.emailVerified ?? false,
        phone_verified: adminUser?.phoneVerified ?? false,
        address: organization.address || adminUser?.address || null,
        city: organization.city || adminUser?.city || null,
        district: organization.district || adminUser?.district || null,
        state: organization.state || adminUser?.state || null,
        country: organization.country || adminUser?.country || null,
        pinCode: organization.pinCode || adminUser?.pinCode || null,
        domain: organization.domain || null,
        plan: planDetails || null,
        createdAt: organization.tenant?.createdAt || organization.createdAt,
        updatedAt: organization.tenant?.updatedAt || organization.updatedAt,
        //   tenant: organization.tenant || null,
        //   organization: {
        //     id: organization.id,
        //     name: organization.name,
        //     status: organization.status,
        //     isDraft: organization.isDraft,
        //   },
        //   admin_user: adminUser
        //     ? {
        //         id: adminUser.id,
        //         full_name: adminUser.fullName,
        //         first_name: adminUser.firstName,
        //         last_name: adminUser.lastName,
        //         email: adminUser.email,
        //         user_name: adminUser.userName,
        //         phone: adminUser.phone,
        //         status: adminUser.status,
        //         roles: adminUser.roleUsers.map((ru) => ru.role.name),
        //       }
        //     : null,
      };

      return {
        pagination: {
          current_page: 1,
          per_page: size,
          total: 1,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [singleTenantRecord],
        columns,
      };
    }

    // --- CASE 2: SUPER ADMIN (No organizationId header) ---
    const sortFieldMap = {
      id: "id",
      name: "name",
      created_at: "createdAt",
      createdAt: "createdAt",
      updated_at: "updatedAt",
      updatedAt: "updatedAt",
      status: "status",
    };

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (prismaField) {
        orderBy = { [prismaField]: order };
      }
    }

    const where = {};
    if (status) {
      where.status = status;
    }
    if (search?.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: "insensitive" } },
        { description: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const totalTenants = await prisma.tenant.count({ where });

    if (totalTenants === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    const tenants = await prisma.tenant.findMany({
      where,
      include: {
        organizations: {
          include: {
            users: {
              include: {
                roleUsers: {
                  include: {
                    role: true,
                  },
                },
              },
            },
            subscriptions: {
              where: { deletedAt: null },
              include: {
                license: true,
              },
            },
            organizationLicenses: {
              include: {
                license: true,
              },
            },
          },
        },
      },
      skip,
      take: size,
      orderBy,
    });

    const lastPage = Math.ceil(totalTenants / size) || 1;

    const transformedTenants = tenants.map((tenant) => {
      const allUsers = tenant.organizations.flatMap((org) => org.users);
      const adminUsers = allUsers.filter((user) =>
        user.roleUsers.some((ru) => ru.role.slug === "admin"),
      );
      const primaryAdmin = adminUsers[0] || allUsers[0] || null;
      const primaryOrg = tenant.organizations[0] || null;

      const allSubscriptions = tenant.organizations.flatMap(
        (org) => org.subscriptions || [],
      );
      const activeSubscription =
        allSubscriptions
          .filter((sub) => sub.status === "active" && !sub.deletedAt)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] ||
        null;

      const period = activeSubscription ? activeSubscription.period : null;

      const planDetails = tenant.organizations.flatMap((organization) =>
        (organization.organizationLicenses || []).map((organizationLicense) => {
          const subForLicense = (organization.subscriptions || [])
            .filter(
              (sub) =>
                sub.licenseId === organizationLicense.licenseId &&
                !sub.deletedAt,
            )
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

          return {
            licenseId: organizationLicense.licenseId,
            licenseName: organizationLicense.license?.name || null,
            numberOfLicenses: organizationLicense.totalLicenses,
            availableLicenses: organizationLicense.availableLicenses,
            status: organizationLicense.status,
            period: subForLicense?.period || period || null,
            startDate: organizationLicense.startDate,
            endDate: organizationLicense.endDate,
          };
        }),
      );

      return {
        id: tenant.id,
        name: tenant.name,
        tenantName: tenant.name,
        description: tenant.description,
        status: tenant.status,
        firstName: primaryAdmin?.firstName || null,
        lastName: primaryAdmin?.lastName || null,
        userName: primaryAdmin?.userName || null,
        email: primaryAdmin?.email || null,
        phone: primaryAdmin?.phone || null,
        email_verified: primaryAdmin?.emailVerified ?? false,
        phone_verified: primaryAdmin?.phoneVerified ?? false,
        address: primaryOrg?.address || primaryAdmin?.address || null,
        city: primaryOrg?.city || primaryAdmin?.city || null,
        district: primaryOrg?.district || primaryAdmin?.district || null,
        state: primaryOrg?.state || primaryAdmin?.state || null,
        country: primaryOrg?.country || primaryAdmin?.country || null,
        pinCode: primaryOrg?.pinCode || primaryAdmin?.pinCode || null,
        domain: primaryOrg?.domain || null,
        plan: planDetails || null,
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
        organizations_count: tenant.organizations.length,
        // users: adminUsers.map((user) => ({
        //   id: user.id,
        //   full_name: user.fullName,
        //   email: user.email,
        //   user_name: user.userName,
        //   status: user.status,
        // })),
      };
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TENANT_VIEW,
      resourceType: "tenant",
      metadata: { page, size, total: totalTenants },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalTenants,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: transformedTenants,
      columns,
    };
  } catch (error) {
    console.error("Error getting tenants:", error);
    throw error;
  }
};

export const getTenant = async (context) => {
  const { req } = context;
  const { id: tenantId } = req.params;
  try {
    if (!tenantId) {
      throw { status: HTTP_BAD_REQUEST, message: "Tenant ID is required" };
    }

    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = await getUserId(req.headers);
    const authRole = await getRole(req.headers);

    const isSuperAdmin =
      authRole === "super-admin" || authRole === "super_admin";

    if (organizationId && !isSuperAdmin) {
      // Get the organization from the authenticated user's context
      const organization = await prisma.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: {
          id: true,
          tenantId: true,
        },
      });

      if (!organization) {
        throw { status: HTTP_NOT_FOUND, message: "Organization not found" };
      }

      if (organization.tenantId !== tenantId) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "You are not authorized to access this tenant",
        };
      }
    } else if (!isSuperAdmin) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You are not authorized to access this tenant",
      };
    }

    const tenant = await prisma.tenant.findUnique({
      where: {
        id: tenantId,
      },
      include: {
        organizations: {
          include: {
            users: {
              include: {
                roleUsers: {
                  include: {
                    role: true,
                  },
                },
              },
            },

            organizationLicenses: {
              include: {
                license: true,
              },
            },

            subscriptions: {
              include: {
                license: true,
              },
            },
          },
        },
      },
    });

    if (!tenant) {
      throw { status: HTTP_NOT_FOUND, message: "Tenant not found" };
    }

    const allUsers = tenant.organizations.flatMap(
      (organization) => organization.users,
    );

    const adminUsers = allUsers.filter((user) =>
      user.roleUsers.some((roleUser) => roleUser.role.slug === "admin"),
    );

    const primaryAdmin =
      (currentUserId && allUsers.find((user) => user.id === currentUserId)) ||
      adminUsers[0] ||
      allUsers[0] ||
      null;

    const primaryOrganization = tenant.organizations[0] || null;

    const allSubscriptions = tenant.organizations.flatMap(
      (org) => org.subscriptions || [],
    );
    const activeSubscription =
      allSubscriptions
        .filter((sub) => sub.status === "active" && !sub.deletedAt)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] ||
      null;

    const period = activeSubscription ? activeSubscription.period : null;

    const planDetails = tenant.organizations.flatMap((organization) =>
      organization.organizationLicenses.map((organizationLicense) => {
        const subForLicense = (organization.subscriptions || [])
          .filter(
            (sub) =>
              sub.licenseId === organizationLicense.licenseId && !sub.deletedAt,
          )
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

        return {
          licenseId: organizationLicense.licenseId,
          licenseName: organizationLicense.license?.name || null,
          numberOfLicenses: organizationLicense.totalLicenses,
          availableLicenses: organizationLicense.availableLicenses,
          status: organizationLicense.status,
          period: subForLicense?.period || period || null,
          startDate: organizationLicense.startDate,
          endDate: organizationLicense.endDate,
        };
      }),
    );

    const formattedTenant = {
      id: tenant.id,
      tenantName: tenant.name,

      description: tenant.description,

      status: tenant.status,

      firstName: primaryAdmin?.firstName || null,

      lastName: primaryAdmin?.lastName || null,

      userName: primaryAdmin?.userName || null,

      email: primaryAdmin?.email || null,

      phone: primaryAdmin?.phone || null,

      email_verified: primaryAdmin?.emailVerified ?? false,

      phone_verified: primaryAdmin?.phoneVerified ?? false,

      address: primaryOrganization?.address || primaryAdmin?.address || null,

      city: primaryOrganization?.city || primaryAdmin?.city || null,

      district: primaryOrganization?.district || primaryAdmin?.district || null,

      state: primaryOrganization?.state || primaryAdmin?.state || null,

      country: primaryOrganization?.country || primaryAdmin?.country || null,

      pinCode: primaryOrganization?.pinCode || primaryAdmin?.pinCode || null,

      domain: primaryOrganization?.domain || null,

      plan: planDetails,
      createdAt: tenant.createdAt,

      updatedAt: tenant.updatedAt,
    };

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TENANT_VIEW,
      resourceType: "tenant",
      resourceId: tenant.id,
      metadata: { name: tenant.name },
    });

    return formattedTenant;
  } catch (error) {
    console.error("Error getting tenant by ID:", error);
    throw error;
  }
};

export const updateTenantRepo = async (context) => {
  const { id } = context.req.params;
  const { name, description } = context.req.body;

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id },
    });

    if (!tenant) {
      throw { status: HTTP_NOT_FOUND, message: "Tenant not found." };
    }

    if (name && name !== tenant.name) {
      const existingTenant = await prisma.tenant.findFirst({
        where: {
          name,
          NOT: { id },
        },
      });
      if (existingTenant) {
        throw {
          status: HTTP_CONFLICT,
          message: "Tenant name already exists.",
        };
      }
    }

    const updateData = {};
    if (name) updateData.name = name;
    if (description !== undefined) updateData.description = description;

    const updatedTenant = await prisma.tenant.update({
      where: { id },
      data: updateData,
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TENANT_UPDATE,
      resourceType: "tenant",
      resourceId: updatedTenant.id,
      metadata: {
        name: updatedTenant.name,
      },
    });

    return {
      id: updatedTenant.id,
      name: updatedTenant.name,
      description: updatedTenant.description,
      status: updatedTenant.status,
      createdAt: updatedTenant.createdAt,
      updatedAt: updatedTenant.updatedAt,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const deleteTenantRepo = async (context) => {
  const { id } = context.req.params;

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        organizations: {
          include: {
            users: true,
          },
        },
      },
    });

    if (!tenant) {
      throw { status: HTTP_NOT_FOUND, message: "Tenant not found." };
    }

    const allUsers = tenant.organizations.flatMap((org) => org.users);
    if (allUsers.length > 0) {
      throw {
        status: HTTP_CONFLICT,
        message:
          "Cannot delete tenant with existing users. Remove all users first.",
      };
    }

    await prisma.tenant.delete({
      where: { id },
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TENANT_DELETE,
      resourceType: "tenant",
      resourceId: tenant.id,
      metadata: {
        name: tenant.name,
      },
    });

    return {
      id: tenant.id,
      name: tenant.name,
      deletedAt: new Date(),
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateUserRepo = async (context) => {
  const { id } = context.req.params;
  const { fullName, phone, email, userName } = context.req.body;

  try {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    const conditions = [];
    if (phone) conditions.push({ phone });
    if (email) conditions.push({ email });
    if (userName) conditions.push({ userName });

    if (conditions.length) {
      const existingUser = await prisma.user.findFirst({
        where: {
          AND: [{ OR: conditions }, { NOT: { id } }],
        },
      });
      if (existingUser) {
        throw {
          status: HTTP_CONFLICT,
          message: "Phone, email or username already exists",
        };
      }
    }

    const updateData = {};
    if (fullName) updateData.fullName = fullName;
    if (phone) updateData.phone = phone;
    if (email) updateData.email = email;
    if (userName) updateData.userName = userName;

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    return {
      id: updatedUser.id,
      fullName: updatedUser.fullName,
      firstName: updatedUser.firstName,
      lastName: updatedUser.lastName,
      email: updatedUser.email,
      userName: updatedUser.userName,
      phone: updatedUser.phone,
      status: updatedUser.status,
      organizationId: updatedUser.organizationId,
      createdAt: updatedUser.createdAt,
      updatedAt: updatedUser.updatedAt,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const deleteUserRepo = async (context) => {
  const { id } = context.req.params;

  try {
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        roleUsers: true,
      },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.roleUser.deleteMany({
        where: { userId: id },
      });

      await tx.user.delete({
        where: { id },
      });
    });

    return {
      id: user.id,
      email: user.email,
      deletedAt: new Date(),
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateUserStatusRepo = async (context) => {
  const { id } = context.req.params;
  const { status } = context.req.body;

  try {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { status },
    });

    return {
      id: updatedUser.id,
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      status: updatedUser.status,
      updatedAt: updatedUser.updatedAt,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createTenantByAdminRepo = async (context) => {
  const {
    firstName,
    lastName,
    tenantName,
    userName,
    phone,
    email,
    password,
    plan,
    address,
    city,
    district,
    state,
    country,
    pinCode,
    domain,
  } = context.req.body;

  const authRole = await getRole(context.req.headers);
  const currentUserId = await getUserId(context.req.headers);

  if (authRole !== "super-admin" && authRole !== "super_admin") {
    throw {
      status: HTTP_FORBIDDEN,
      message: "Only super admins can perform this action.",
    };
  }

  try {
    const normalizedEmail = email.toLowerCase();

    const isExistingTenant = await prisma.tenant.findFirst({
      where: { name: tenantName },
    });
    if (isExistingTenant) {
      throw {
        status: HTTP_CONFLICT,
        message: "Tenant name already exists.",
      };
    }

    const isExistingUser = await prisma.user.findFirst({
      where: {
        OR: [{ userName }, { email: normalizedEmail }, { phone }],
      },
    });

    if (isExistingUser) {
      if (isExistingUser.userName === userName) {
        throw { status: HTTP_CONFLICT, message: "Username already exists." };
      }
      if (isExistingUser.email === normalizedEmail) {
        throw { status: HTTP_CONFLICT, message: "Email already exists." };
      }
      if (isExistingUser.phone === phone) {
        throw { status: HTTP_CONFLICT, message: "Phone already exists." };
      }
    }

    const normalizedPlan = plan.map((item) => ({
      license_id: Number(item.licenseId),
      number_of_licenses: Number(item.numberOfLicenses),
      period: item.period,
    }));

    const licenseIds = normalizedPlan.map((item) => item.license_id);
    const licenses = await prisma.license.findMany({
      where: {
        id: { in: licenseIds },
        deletedAt: null,
      },
    });

    if (licenses.length !== licenseIds.length) {
      const foundIds = licenses.map((l) => l.id);
      const missingIds = licenseIds.filter((id) => !foundIds.includes(id));
      throw {
        status: HTTP_NOT_FOUND,
        message: `License(s) not found: ${missingIds.join(", ")}`,
      };
    }

    let subtotal = 0;
    const planDetails = normalizedPlan.map((planItem) => {
      const license = licenses.find((l) => l.id === planItem.license_id);
      const numberOfLicenses = planItem.number_of_licenses;
      const unitPrice =
        planItem.period === "yearly"
          ? Number(license.yearlyCost)
          : Number(license.monthlyCost);
      const planAmount = unitPrice * numberOfLicenses;
      subtotal += planAmount;

      return {
        license_id: license.id,
        license_name: license.name,
        number_of_licenses: numberOfLicenses,
        period: planItem.period,
        unit_price: unitPrice,
        total_amount: Number(planAmount.toFixed(2)),
      };
    });

    const tax = await prisma.tax.findFirst({
      where: { type: "GST", deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const gstPercentage = tax?.rate ?? 18;
    const gstAmount = Number(((subtotal * gstPercentage) / 100).toFixed(2));
    const totalAmount = Number((subtotal + gstAmount).toFixed(2));

    if (totalAmount <= 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Calculated plan total amount must be greater than zero",
      };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const confirmedLicenseId = normalizedPlan[0].license_id;
    const confirmedNoOfLicenses = normalizedPlan[0].number_of_licenses;
    const period = normalizedPlan[0].period;

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: tenantName,
          status: "inactive",
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: tenantName,
          tenantId: tenant.id,
          isDraft: true,
          status: "inactive",
          address: address || null,
          city: city || null,
          district: district || null,
          state: state || null,
          country: country || null,
          pinCode: pinCode || null,
          domain: domain || null,
        },
      });

      // Create Admin Role
      let adminRole = await tx.role.findFirst({
        where: {
          slug: "admin",
          organizationId: organization.id,
          deletedAt: null,
        },
      });

      if (!adminRole) {
        adminRole = await tx.role.create({
          data: {
            name: "Admin",
            slug: "admin",
            isGlobal: false,
            organizationId: organization.id,
          },
        });
      }

      // Create Client Role
      let clientRole = await tx.role.findFirst({
        where: {
          slug: "client",
          organizationId: organization.id,
          deletedAt: null,
        },
      });

      if (!clientRole) {
        clientRole = await tx.role.create({
          data: {
            name: "Client",
            slug: "client",
            isGlobal: false,
            organizationId: organization.id,
          },
        });
      }

      // Get permissions available in purchased license
      const planPermissions = await tx.planPermission.findMany({
        where: {
          licenseId: confirmedLicenseId,
        },
        select: {
          permissionId: true,
          permission: {
            select: {
              id: true,
              slug: true,
            },
          },
        },
      });

      // Admin → All permissions available in purchased license
      const adminPermissionIds = [
        ...new Set(planPermissions.map((pp) => pp.permissionId)),
      ];

      if (adminPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: adminPermissionIds.map((permissionId) => ({
            roleId: adminRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Client → Only view permissions
      const clientPermissionIds = [
        ...new Set(
          planPermissions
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

      // Create initial organization user
      const fullName = `${firstName} ${lastName}`.trim();

      const user = await tx.user.create({
        data: {
          fullName,
          firstName,
          lastName,
          email: normalizedEmail,
          userName,
          phone,
          password: hashedPassword,
          organizationId: organization.id,
          status: "inactive",
          emailVerified: true,
          address: address || null,
          city: city || null,
          district: district || null,
          state: state || null,
          country: country || null,
          pinCode: pinCode || null,
        },
      });

      // Initial user gets Admin role
      await tx.roleUser.create({
        data: {
          userId: user.id,
          roleId: adminRole.id,
        },
      });

      // Create Organization License FIRST
      const orgLicense = await tx.organizationLicense.create({
        data: {
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          totalLicenses: confirmedNoOfLicenses,
          availableLicenses: confirmedNoOfLicenses,
          startDate: new Date(),
          status: "active",
        },
      });

      // Create Subscription SECOND with organizationLicenseId
      const sub = await tx.subscription.create({
        data: {
          status: "inactive",
          period: period,
          startDate: new Date(),
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          organizationLicenseId: orgLicense.id,
          amount: subtotal,
          taxRate: gstPercentage,
          taxAmount: gstAmount,
          totalAmount: totalAmount,
        },
      });

      // Create License History THIRD linking both
      await tx.licenseHistory.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          licenseId: confirmedLicenseId,
          subscriptionId: sub.id,
          organizationLicenseId: orgLicense.id,
        },
      });

      const receipt = `rcpt_${tenant.id.slice(0, 8)}_${Date.now()}`;
      const razorpayOrder = await createOrder({
        amount: Math.round(totalAmount * 100),
        currency: "INR",
        receipt,
        notes: {
          tenantId: tenant.id,
          organizationId: organization.id,
          email: normalizedEmail,
        },
      });

      await tx.payment.create({
        data: {
          subscriptionId: sub.id,
          organizationId: organization.id,
          amount: subtotal,
          totalAmount: totalAmount,
          taxRate: gstPercentage,
          taxAmount: gstAmount,
          paymentMethod: "upi",
          status: "pending",
          transactionId: razorpayOrder.id,
        },
      });

      return {
        tenant,
        organization,
        user,
        subscription: sub,
        organizationLicense: orgLicense,
        razorpayOrder,
      };
    });

    await redisService.set(
      `registration:${normalizedEmail}`,
      JSON.stringify({
        firstName,
        lastName,
        tenantName,
        phone,
        email: normalizedEmail,
        userName,
        password: hashedPassword,
        plan: normalizedPlan,
        address,
        city,
        district,
        state,
        country,
        pinCode,
        domain,
        isVerified: true,
      }),
      86400,
    );

    await createAuditLog(context, {
      organizationId: result.organization.id,
      targetUserId: result.user.id,
      action: AUDIT_ACTIONS.TENANT_CREATE,
      resourceType: "tenant",
      resourceId: result.tenant.id,
      metadata: {
        tenantId: result.tenant.id,
        organizationId: result.organization.id,
        adminUserId: result.user.id,
        razorpayOrderId: result.razorpayOrder.id,
      },
    });

    return {
      tenant_id: result.tenant.id,
      tenant_name: result.tenant.name,
      organization_id: result.organization.id,
      admin_user: {
        id: result.user.id,
        full_name: result.user.fullName,
        email: result.user.email,
        user_name: result.user.userName,
      },
      order: {
        id: result.razorpayOrder.id,
        entity: result.razorpayOrder.entity,
        amount: result.razorpayOrder.amount,
        amount_paid: result.razorpayOrder.amount_paid,
        amount_due: result.razorpayOrder.amount_due,
        currency: result.razorpayOrder.currency,
        receipt: result.razorpayOrder.receipt,
        status: result.razorpayOrder.status,
      },
      subtotal,
      gst_percentage: gstPercentage,
      gst_amount: gstAmount,
      total_amount: totalAmount,
      plan: planDetails,
    };
  } catch (error) {
    console.error("Error creating tenant by admin:", error);
    throw error;
  }
};

export const updateOrganizationDetailsRepo = async (context) => {
  const { req } = context;
  const userId = getUserId(req.headers);
  const organizationIdFromHeader = getOrganizationId(req.headers);

  try {
    if (!userId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Unauthorized access",
      };
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isGlobal: true,
        isClient: true,
        organizationId: true,
      },
    });

    if (!currentUser) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found",
      };
    }

    if (currentUser.isGlobal) {
      throw {
        status: HTTP_FORBIDDEN,
        message:
          "Super admin is not allowed to update tenant organization details via this endpoint",
      };
    }

    if (currentUser.isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Client is not allowed to update tenant organization details",
      };
    }

    const organizationId =
      currentUser.organizationId || organizationIdFromHeader;

    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found for the user",
      };
    }

    const existingOrg = await prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!existingOrg) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const {
      name,
      description,
      domain,
      address,
      city,
      district,
      state,
      country,
      pinCode,
    } = req.body;

    const orgUpdateData = {};
    if (name !== undefined) orgUpdateData.name = name;
    if (description !== undefined) orgUpdateData.description = description;
    if (domain !== undefined) orgUpdateData.domain = domain;
    if (address !== undefined) orgUpdateData.address = address;
    if (city !== undefined) orgUpdateData.city = city;
    if (district !== undefined) orgUpdateData.district = district;
    if (state !== undefined) orgUpdateData.state = state;
    if (country !== undefined) orgUpdateData.country = country;
    if (pinCode !== undefined) orgUpdateData.pinCode = pinCode;

    const userUpdateData = {};
    if (address !== undefined) userUpdateData.address = address;
    if (city !== undefined) userUpdateData.city = city;
    if (district !== undefined) userUpdateData.district = district;
    if (state !== undefined) userUpdateData.state = state;
    if (country !== undefined) userUpdateData.country = country;
    if (pinCode !== undefined) userUpdateData.pinCode = pinCode;

    const results = await prisma.$transaction([
      prisma.organization.update({
        where: { id: organizationId },
        data: orgUpdateData,
      }),
      ...(Object.keys(userUpdateData).length > 0
        ? [
            prisma.user.update({
              where: { id: userId },
              data: userUpdateData,
            }),
          ]
        : []),
    ]);

    const updatedOrg = results[0];
    const updatedUser = Object.keys(userUpdateData).length > 0 ? results[1] : null;

    await createAuditLog(context, {
      organizationId,
      targetUserId: userId,
      action: AUDIT_ACTIONS.SETTINGS_UPDATE,
      resourceType: "organization",
      resourceId: organizationId,
      metadata: {
        updatedFields: Object.keys(orgUpdateData),
      },
    });

    return {
      organization: {
        id: updatedOrg.id,
        name: updatedOrg.name,
        description: updatedOrg.description,
        domain: updatedOrg.domain,
        address: updatedOrg.address,
        city: updatedOrg.city,
        district: updatedOrg.district,
        state: updatedOrg.state,
        country: updatedOrg.country,
        pin_code: updatedOrg.pinCode,
        updated_at: updatedOrg.updatedAt,
      },
      user: updatedUser
        ? {
            id: updatedUser.id,
            address: updatedUser.address,
            city: updatedUser.city,
            district: updatedUser.district,
            state: updatedUser.state,
            country: updatedUser.country,
            pin_code: updatedUser.pinCode,
            updated_at: updatedUser.updatedAt,
          }
        : null,
    };
  } catch (error) {
    console.error("Error in updateOrganizationDetailsRepo:", error);
    throw error;
  }
};


