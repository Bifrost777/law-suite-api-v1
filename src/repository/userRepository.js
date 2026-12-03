import prisma from "../config/prismaClient.js";
import bcrypt from "bcrypt";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";
import {
  mapToPrismaData,
  userTransformer,
  userSelect,
} from "../utils/userHelper.js";


const getCurrentUserClientStatus = async (headers, organizationId) => {
  const userId = getUserId(headers);
  if (!userId) return { userId: null, isClient: false };
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      ...(organizationId ? { organizationId } : {}),
      deletedAt: null,
    },
    select: { id: true, isClient: true },
  });
  return { userId, isClient: user?.isClient === true };
};

// create a user

export const createUser = async (context) => {
  const { req } = context;
  const body = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message:
          "Organization ID is required. Cannot create user without organization.",
      };
    }

    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );
    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to create users.",
      };
    }

    // Uniqueness checks
    const orConditions = [
      { email: body.email },
      { userName: body.user_name || body.userName },
    ];
    if (body.phone) orConditions.push({ phone: body.phone });
    if (body.bar_council_number)
      orConditions.push({ barCouncilNumber: body.bar_council_number });

    const existingUser = await prisma.user.findFirst({
      where: { OR: orConditions },
    });
    if (!body.dob) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Date of birth is required.",
      };
    }

    const dob = new Date(body.dob);

    if (isNaN(dob.getTime())) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid date of birth.",
      };
    }

    if (dob > new Date()) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Date of birth cannot be a future date.",
      };
    }
    if (existingUser) {
      if (existingUser.email === body.email) {
        throw { status: HTTP_CONFLICT, message: "Email already exists." };
      }
      if (existingUser.userName === (body.user_name || body.userName)) {
        throw { status: HTTP_CONFLICT, message: "Username already exists." };
      }
      if (body.phone && existingUser.phone === body.phone) {
        throw {
          status: HTTP_CONFLICT,
          message: "Phone number already exists.",
        };
      }
      if (
        body.bar_council_number &&
        existingUser.barCouncilNumber === body.bar_council_number
      ) {
        throw {
          status: HTTP_CONFLICT,
          message: "Bar council number already exists.",
        };
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(body.password, 10);

    // Map snake_case → camelCase
    const prismaData = mapToPrismaData(body);

    // Set computed/default fields
    prismaData.password = hashedPassword;
    prismaData.organizationId = organizationId;
    prismaData.status = "pending";
    prismaData.isClient = false;

    // Remove confirm_password if somehow present
    delete prismaData.confirm_password;

    if (!body.role_id) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Role is required.",
      };
    }

    const role = await prisma.role.findUnique({
      where: {
        id: Number(body.role_id),
      },
    });

    if (!role) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid role selected.",
      };
    }

    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: prismaData,
      });

      await tx.roleUser.create({
        data: {
          userId: createdUser.id,
          roleId: Number(body.role_id),
        },
      });

      return createdUser;
    });

    const userWithRole = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        ...userSelect,
        roleUsers: {
          where: { deletedAt: null },
          include: {
            role: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.USER_CREATE,
      resourceType: "user",
      resourceId: user.id,
      metadata: {
        email: user.email,
        userName: user.userName,
        fullName: user.fullName,
      },
    });

    return userTransformer(userWithRole);
  } catch (e) {
    console.error(`Error creating user: ${e.message}`);
    throw e;
  }
};

// To get a users
export const getUsers = async (context) => {
  const { req } = context;
  try {
    let { page, size, sort, status, search, role } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;
    const organizationId = await getOrganizationId(req.headers);

    const sortFieldMap = {
      id: "id",
      full_name: "fullName",
      first_name: "firstName",
      last_name: "lastName",
      email: "email",
      user_name: "userName",
      phone: "phone",
      status: "status",
      profile_image: "profileImage",
      dob: "dob",
      gender: "gender",
      address: "address",
      city: "city",
      district: "district",
      state: "state",
      country: "country",
      pin_code: "pinCode",
      specialization: "specialization",
      aadhar_number: "aadharNumber",
      pan_number: "panNumber",
      bar_council_number: "barCouncilNumber",
      experience_years: "experienceYears",
      email_verified: "emailVerified",
      phone_verified: "phoneVerified",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field]; // map to Prisma field

      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }
    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    const where = {
      deletedAt: null,
      ...(isClient ? { id: userId } : { isClient: false }),
    };

    if (organizationId) {
      // Tenant Admin
      where.organizationId = organizationId;
    } else {
      // Super Admin
      where.organizationId = null;
    }

    if (status) where.status = status;

    if (role) {
      where.roleUsers = {
        some: {
          deletedAt: null,
          role: {
            slug: role.toLowerCase(),
          },
        },
      };
    }

    // Search filter (fullName, email, userName)
    if (search && search.trim()) {
      where.OR = [
        { fullName: { contains: search.trim(), mode: "insensitive" } },
        { email: { contains: search.trim(), mode: "insensitive" } },
        { userName: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const totalUsers = await prisma.user.count({ where });
    const users = await prisma.user.findMany({
      where,
      orderBy,
      skip,
      take: size,
      select: {
        ...userSelect,
        roleUsers: {
          where: { deletedAt: null },
          include: { role: true },
        },
      },
    });

    const lastPage = Math.ceil(totalUsers / size);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      if (sort) params.set("sort", sort);
      if (status) params.set("status", status);
      if (search) params.set("search", search);
      if (role) params.set("role", role);
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      full_name: "FULL NAME",
      first_name: "FIRST NAME",
      last_name: "LAST NAME",
      user_name: "USERNAME",
      email: "EMAIL",
      phone: "PHONE",
      gender: "GENDER",
      status: "STATUS",
      role_id: "ROLE ID",
      role_name: "ROLE NAME",
      profile_image: "PROFILE IMAGE",
      dob: "DATE OF BIRTH",
      address: "ADDRESS",
      city: "CITY",
      district: "DISTRICT",
      state: "STATE",
      country: "COUNTRY",
      pin_code: "PIN CODE",
      specialization: "SPECIALIZATION",
      aadhar_number: "AADHAR NUMBER",
      pan_number: "PAN NUMBER",
      bar_council_number: "BAR COUNCIL NUMBER",
      experience_years: "EXPERIENCE (YEARS)",
      email_verified: "EMAIL VERIFIED",
      phone_verified: "PHONE VERIFIED",
      two_factor_enabled: "TWO FACTOR ENABLED",
      is_client: "IS CLIENT",
      client_type: "CLIENT TYPE",
      organization_id: "ORGANIZATION ID",
      last_login_at: "LAST LOGIN AT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!users || users.length === 0) {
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

    const transformedUsers = users.map((user) => ({
      id: user.id,
      full_name: user.fullName,
      first_name: user.firstName,
      last_name: user.lastName,
      user_name: user.userName,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      status: user.status,
      role_id: user.roleUsers?.[0]?.role?.id ?? null,
      role_name: user.roleUsers?.[0]?.role?.name ?? null,
      profile_image: user.profileImage,
      dob: user.dob,
      address: user.address,
      city: user.city,
      district: user.district,
      state: user.state,
      pin_code: user.pinCode,
      country: user.country,
      specialization: user.specialization,
      aadhar_number: user.aadharNumber,
      pan_number: user.panNumber,
      bar_council_number: user.barCouncilNumber,
      experience_years: user.experienceYears,
      email_verified: user.emailVerified,
      phone_verified: user.phoneVerified,
      two_factor_enabled: user.twoFactorEnabled,
      is_client: user.isClient,
      client_type: user.clientType,
      organization_id: user.organizationId,
      subscription_id: user.subscriptionId ?? null,
      subscription: user.subscription
        ? {
            id: user.subscription.id,
            status: user.subscription.status,
            license_id: user.subscription.licenseId,
            license_name: user.subscription.license?.name || null,
          }
        : null,
      last_login_at: user.lastLoginAt,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.USER_VIEW,
      resourceType: "user",
      metadata: { page, size, total: totalUsers },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalUsers,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: transformedUsers,
      columns,
    };
  } catch (error) {
    console.error("Error getting users:", error);
    throw error;
  }
};

// =========================================================
// GET USER
// =========================================================
export const getUser = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const authRole = getRole(req.headers);
  const organizationId = getOrganizationId(req.headers);
  const isSuperAdmin = authRole === "super-admin" || authRole === "super_admin";

  try {
    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient && id !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only view your own user profile.",
      };
    }

    const user = await prisma.user.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(isClient ? {} : { isClient: false }),
      },
      select: {
        ...userSelect,
        roleUsers: {
          where: { deletedAt: null },
          include: { role: true },
        },
      },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    if (isSuperAdmin) {
      const allowedRoles = ["admin", "super-admin", "super_admin"];
      const isAllowedTarget =
        allowedRoles.includes(user.role?.slug) ||
        allowedRoles.includes(user.role?.name?.toLowerCase()) ||
        user.roleUsers?.some(
          (ru) =>
            allowedRoles.includes(ru.role?.slug) ||
            allowedRoles.includes(ru.role?.name?.toLowerCase()),
        );

      if (!isAllowedTarget) {
        throw {
          status: HTTP_FORBIDDEN,
          message:
            "Access denied - Super Admin can only view Tenant Admins and Super Admins.",
        };
      }
    } else {
      if (!organizationId || user.organizationId !== organizationId) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "Access denied - user belongs to different organization.",
        };
      }
    }

    await createAuditLog(context, {
      organizationId: user.organizationId,
      targetUserId: user.id,
      action: AUDIT_ACTIONS.USER_VIEW,
      resourceType: "user",
      resourceId: user.id,
      metadata: { email: user.email, fullName: user.fullName },
    });

    return userTransformer(user);
  } catch (error) {
    if (error.status) throw error;
    console.error("getUser error:", error);
    throw error;
  }
};

// UPDATE USER
export const updateUser = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const body = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient && id !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only update your own user profile.",
      };
    }

    if (isClient) {
      delete body.role;
      delete body.role_id;
      delete body.is_client;
      delete body.isClient;
      delete body.status;
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(isClient ? {} : { isClient: false }),
      },
    });

    if (!existing) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    if (organizationId && existing.organizationId !== organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access denied - user belongs to different organization.",
      };
    }

    // Uniqueness checks for email, userName, barCouncilNumber
    if (body.email && body.email !== existing.email) {
      const emailExists = await prisma.user.findFirst({
        where: { email: body.email, id: { not: id } },
      });
      if (emailExists) {
        throw { status: HTTP_CONFLICT, message: "Email already exists." };
      }
    }

    if (body.user_name && body.user_name !== existing.userName) {
      const userNameExists = await prisma.user.findFirst({
        where: { userName: body.user_name, id: { not: id } },
      });
      if (userNameExists) {
        throw { status: HTTP_CONFLICT, message: "Username already exists." };
      }
    }

    if (
      body.bar_council_number &&
      body.bar_council_number !== existing.barCouncilNumber
    ) {
      const barExists = await prisma.user.findFirst({
        where: { barCouncilNumber: body.bar_council_number, id: { not: id } },
      });
      if (barExists) {
        throw {
          status: HTTP_CONFLICT,
          message: "Bar council number already exists.",
        };
      }
    }

    // Map snake_case → camelCase
    const updateData = mapToPrismaData(body);

    // Auto-compute fullName if first_name/last_name/full_name changed
    if (body.full_name !== undefined) {
      updateData.fullName = body.full_name;
    } else if (body.first_name !== undefined || body.last_name !== undefined) {
      const fn =
        body.first_name !== undefined ? body.first_name : existing.firstName;
      const ln =
        body.last_name !== undefined ? body.last_name : existing.lastName;
      updateData.fullName = `${fn || ""}${ln ? " " + ln : ""}`.trim();
    }

    if (body.role_id) {
      const role = await prisma.role.findUnique({
        where: { id: Number(body.role_id) },
      });

      if (!role) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid role selected.",
        };
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: updateData,
      });

      // Update role
      if (body.role_id) {
        await tx.roleUser.updateMany({
          where: {
            userId: id,
            deletedAt: null,
          },
          data: {
            roleId: Number(body.role_id),
          },
        });
      }

      return tx.user.findUnique({
        where: { id },
        select: {
          ...userSelect,
          roleUsers: {
            where: { deletedAt: null },
            include: {
              role: true,
            },
          },
        },
      });
    });

    await createAuditLog(context, {
      organizationId: updated.organizationId,
      targetUserId: updated.id,
      action: AUDIT_ACTIONS.USER_UPDATE,
      resourceType: "user",
      resourceId: updated.id,
      metadata: {
        changes: Object.keys(updateData).reduce((acc, key) => {
          acc[key] = { old: existing[key], new: updated[key] };
          return acc;
        }, {}),
      },
    });

    return userTransformer(updated);
  } catch (error) {
    if (error.status) throw error;

    if (error.code === "P2002") {
      const target = error.meta?.target;
      throw {
        status: HTTP_CONFLICT,
        message: `A user with this ${target?.join(", ") || "value"} already exists.`,
      };
    }

    if (error.code === "P2025") {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    console.error("updateUser error:", error);
    throw error;
  }
};

// DELETE USER (soft delete)
export const deleteUser = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);

  try {
    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to delete users.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: { id, isClient: false },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found.",
      };
    }

    if (organizationId && existing.organizationId !== organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access denied - user belongs to different organization.",
      };
    }

    await prisma.$transaction(async (tx) => {
      if (existing.subscriptionId && existing.organizationId) {
        const sub = await tx.subscription.findUnique({
          where: { id: existing.subscriptionId },
        });
        if (sub?.organizationLicenseId) {
          const orgLic = await tx.organizationLicense.findUnique({
            where: { id: sub.organizationLicenseId },
          });
          if (orgLic && orgLic.availableLicenses < orgLic.totalLicenses) {
            await tx.organizationLicense.update({
              where: { id: sub.organizationLicenseId },
              data: {
                availableLicenses: { increment: 1 },
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId: existing.organizationId,
          targetUserId: existing.id,
          action: AUDIT_ACTIONS.USER_DELETE,
          resourceType: "user",
          resourceId: existing.id,
          metadata: {
            email: existing.email,
            fullName: existing.fullName,
          },
        },
      });

      await tx.roleUser.deleteMany({
        where: {
          userId: id,
        },
      });

      await tx.user.delete({
        where: { id },
      });
    });

    return "";
  } catch (error) {
    if (error.status) throw error;

    console.error("deleteUser error:", error);

    throw error;
  }
};
// UPDATE PASSWORD
export const updatePassword = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { old_password, new_password } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const requestingUserId = getUserId(req.headers);

  try {
    const user = await prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, password: true, organizationId: true, email: true },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found." };
    }

    if (organizationId && user.organizationId !== organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access denied - user belongs to different organization.",
      };
    }

    // Only the user themselves or an admin can change the password
    const authRole = getRole(req.headers);
    if (
      requestingUserId !== id &&
      authRole !== "admin" &&
      authRole !== "super-admin"
    ) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only change your own password.",
      };
    }

    // Verify old password
    const isMatch = await bcrypt.compare(old_password, user.password);
    if (!isMatch) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Old password is incorrect.",
      };
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(new_password, 10);

    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    await createAuditLog(context, {
      organizationId: user.organizationId,
      targetUserId: user.id,
      action: "update",
      resourceType: "user-password",
      resourceId: user.id,
      metadata: { email: user.email },
    });

    return;
  } catch (error) {
    if (error.status) throw error;
    console.error("updatePassword error:", error);
    throw error;
  }
};
// ASSIGN ROLE
export const assignRole = async (context) => {
  const { req } = context;
  const { id: userId } = req.params;
  const { roleId } = req.body;

  const organizationId = getOrganizationId(req.headers);

  try {
    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to assign roles.",
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw { status: 404, message: "User not found" };
    }
    if (organizationId && user.organizationId !== organizationId) {
      throw {
        status: 403,
        message: "User belongs to a different organization",
      };
    }
    const role = await prisma.role.findUnique({
      where: { id: roleId },
    });

    if (!role) {
      throw { status: 404, message: "Role not found" };
    }
    if (role.organizationId && role.organizationId !== organizationId) {
      throw {
        status: 403,
        message: "Cannot assign role from different organization",
      };
    }
    const roleUser = await prisma.roleUser.upsert({
      where: {
        userId_roleId: {
          userId,
          roleId,
        },
      },
      update: {},
      create: {
        userId,
        roleId,
      },
    });

    await createAuditLog(context, {
      organizationId,
      targetUserId: userId,
      action: AUDIT_ACTIONS.USER_ASSIGN_ROLE,
      resourceType: "role-user",
      resourceId: roleUser.id,
      metadata: {
        user_id: userId,
        role_id: roleId,
      },
    });

    return {
      userId: roleUser.userId,
      roleId: roleUser.roleId,
      message: "Role assigned successfully",
    };
  } catch (error) {
    if (error.status) throw error;

    console.error("assignRole error:", error);
    throw error;
  }
};

// REMOVE ROLE
export const removeRole = async (context) => {
  const { req } = context;
  const { id: userId } = req.params;
  const { roleId } = req.body;

  const organizationId = getOrganizationId(req.headers);

  try {
    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to remove roles.",
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw { status: HTTP_NOT_FOUND, message: "User not found" };
    }

    if (organizationId && user.organizationId !== organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access denied - user belongs to different organization",
      };
    }

    const roleUser = await prisma.roleUser.findFirst({
      where: { userId, roleId, deletedAt: null },
    });

    if (!roleUser) {
      throw { status: HTTP_NOT_FOUND, message: "User does not have this role" };
    }

    await prisma.roleUser.update({
      where: { id: roleUser.id },
      data: { deletedAt: new Date() },
    });

    await createAuditLog(context, {
      organizationId,
      targetUserId: userId,
      action: AUDIT_ACTIONS.USER_REMOVE_ROLE,
      resourceType: "role-user",
      resourceId: roleUser.id,
      metadata: {
        user_id: userId,
        role_id: roleId,
      },
    });

    return;
  } catch (error) {
    if (error.status) throw error;
    console.error("removeRole error:", error);
    throw error;
  }
};

// GET USER PLANS
export const getUserPlans = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Organization not found. Cannot retrieve plans.",
      };
    }
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, tenantId: true },
    });
    if (!organization) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }
    const tax = await prisma.tax.findFirst({
      where: { deletedAt: null },
      select: { rate: true },
    });

    const orgLicenses = await prisma.organizationLicense.findMany({
      where: { organizationId, status: "active", deletedAt: null },
      include: {
        license: {
          include: {
            permissions: {
              include: {
                permission: {
                  select: { id: true, name: true, slug: true },
                },
              },
            },
          },
        },
      },
    });

    const activeLicenseIds = [
      ...new Set(orgLicenses.map((ol) => ol.licenseId)),
    ];
    const userCounts = await prisma.licenseHistory.groupBy({
      by: ["licenseId"],
      where: {
        organizationId,
        licenseId: { in: activeLicenseIds },
      },
      _count: { userId: true },
    });

    const userCountMap = Object.fromEntries(
      userCounts.map((uc) => [uc.licenseId, uc._count.userId]),
    );

    const consolidatedMap = new Map();

    for (const ol of orgLicenses) {
      const lid = ol.licenseId;
      if (!consolidatedMap.has(lid)) {
        consolidatedMap.set(lid, {
          organization_license_ids: [ol.id],
          license_id: ol.license.id,
          license_name: ol.license.name,
          description: ol.license.description,
          monthly_cost: Number(ol.license.monthlyCost),
          yearly_cost: Number(ol.license.yearlyCost),
          total_licenses: ol.totalLicenses,
          available_licenses: ol.availableLicenses,
          assigned_users: userCountMap[lid] || 0,
          start_date: ol.startDate,
          end_date: ol.endDate,
          status: ol.status,
          permissions: ol.license.permissions.map((pp) => ({
            id: pp.permission.id,
            name: pp.permission.name,
            slug: pp.permission.slug,
          })),
        });
      } else {
        const item = consolidatedMap.get(lid);
        item.organization_license_ids.push(ol.id);
        item.total_licenses += ol.totalLicenses;
        item.available_licenses += ol.availableLicenses;

        if (
          ol.startDate &&
          (!item.start_date || new Date(ol.startDate) < new Date(item.start_date))
        ) {
          item.start_date = ol.startDate;
        }

        if (item.end_date !== null) {
          if (!ol.endDate) {
            item.end_date = null;
          } else if (new Date(ol.endDate) > new Date(item.end_date)) {
            item.end_date = ol.endDate;
          }
        }
      }
    }

    const activeLicenses = Array.from(consolidatedMap.values());

    const allMasterLicenses = await prisma.license.findMany({
      where: { status: "active", deletedAt: null },
      include: {
        permissions: {
          include: {
            permission: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    });

    const activeLicenseIdSet = new Set(activeLicenseIds);

    const allPlans = allMasterLicenses.map((l) => ({
      license_id: l.id,
      license_name: l.name,
      description: l.description,
      monthly_cost: Number(l.monthlyCost),
      yearly_cost: Number(l.yearlyCost),
      status: l.status,
      is_current_plan: activeLicenseIdSet.has(l.id),
      permissions: l.permissions.map((pp) => ({
        id: pp.permission.id,
        name: pp.permission.name,
        slug: pp.permission.slug,
      })),
    }));

    return {
      tenant_id: organization.tenantId,
      organization_name: organization.name,
      tax: tax ? Number(tax.rate) : 0,
      active_licenses: activeLicenses,
      licenses: activeLicenses,
      all_plans: allPlans,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("getUserPlans error:", error);
    throw error;
  }
};

//update
export const updateUserStatus = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { status } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const authRole = getRole(req.headers);
  try {
    if (!organizationId) {
      if (authRole == "super-admin") {
        throw {
          status: HTTP_UNAUTHORIZED,
          message: "super Admin cannot update user status",
        };
      }
      throw {
        status: HTTP_UNAUTHORIZED,
        message:
          "Organization ID is required. Cannot update user status without organization.",
      };
    }

    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to update user status.",
      };
    }
    const user = await prisma.user.findFirst({
      where: {
        id: id,
        organizationId,
      },
    });
    if (!user) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "User not found in this organization",
      };
    }
    if (user.status === status) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `User is already ${status}`,
      };
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { status },
    });

    await createAuditLog(context, {
      organizationId,
      targetUserId: updatedUser.id,
      action: AUDIT_ACTIONS.USER_STATUS_CHANGE,
      resourceType: "user",
      resourceId: updatedUser.id,
      metadata: {
        status: updatedUser.status,
      },
    });

    return {
      message: "User status updated successfully",
      data: {
        id: updatedUser.id,
        status: updatedUser.status,
      },
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("updateUserStatus error:", error);
    throw error;
  }
};
