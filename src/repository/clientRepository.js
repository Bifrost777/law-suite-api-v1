import prisma from "../config/prismaClient.js";
import bcrypt from "bcrypt";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { slugBuilder } from "../utils/commonUtils.js";


const getCurrentUserClientStatus = async (headers, organizationId) => {
  const userId = getUserId(headers);
  if (!userId) return { userId: null, isClient: false };
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId, deletedAt: null },
    select: { id: true, isClient: true },
  });
  return { userId, isClient: user?.isClient === true };
};

export const createClientRepo = async (context) => {
  const { req } = context;
  const {
    full_name,
    first_name,
    last_name,
    email,
    user_name,
    phone,
    password,
    role_id,
    gender,
    status,
    date_of_birth,
    dob,
    profile_image,
    address,
    city,
    district,
    state,
    country,
    pin_code,
    aadhar_number,
    pan_number,
    client_type,
  } = req.body;

  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );
    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to create client records.",
      };
    }
    // Check duplicate user

    const existingUser = await prisma.user.findFirst({
      where: {
        organizationId,
        OR: [{ email }, { userName: user_name }, ...(phone ? [{ phone }] : [])],
      },
    });

    if (existingUser) {
      if (existingUser.email === email) {
        throw {
          status: HTTP_CONFLICT,
          message: "Email already exists",
        };
      }
      if (existingUser.userName === user_name) {
        throw {
          status: HTTP_CONFLICT,
          message: "Username already exists",
        };
      }
      if (phone && existingUser.phone === phone) {
        throw {
          status: HTTP_CONFLICT,
          message: "Phone already exists",
        };
      }
    }

    // Validate role

    const roleId = Number(role_id);

    if (!role_id || Number.isNaN(roleId)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Valid role_id is required.",
      };
    }

    const roleRecord = await prisma.role.findFirst({
      where: {
        id: roleId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        organizationId: true,
      },
    });

    if (!roleRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Role not found for this organization.",
      };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const computedFullName = full_name
      ? full_name
      : `${first_name}${last_name ? " " + last_name : ""}`.trim();

    const birthDate =
      date_of_birth || dob ? new Date(date_of_birth || dob) : null;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: computedFullName,
          firstName: first_name,
          lastName: last_name || null,
          email,
          isClient: true,
          userName: user_name,
          phone: phone || null,
          password: hashedPassword,
          gender: gender || null,
          status: status || "active",
          dob: birthDate,
          profileImage: profile_image || null,
          address: address || null,
          city: city || null,
          district: district || null,
          state: state || null,
          country: country || null,
          pinCode: pin_code || null,
          aadharNumber: aadhar_number || null,
          panNumber: pan_number || null,
          clientType: client_type || "individual",
          organizationId,
        },
      });

      await tx.roleUser.create({
        data: {
          userId: user.id,
          roleId: roleRecord.id,
        },
      });

      return user;
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_CREATE,
      resourceType: "client",
      resourceId: result.id,
      metadata: {
        fullName: computedFullName,
        email,
        clientType: client_type || "individual",
        role: roleRecord.name,
        roleId: roleRecord.id,
      },
    });

    return {
      id: result.id,
      full_name: result.fullName,
      first_name: result.firstName,
      last_name: result.lastName,
      email: result.email,
      user_name: result.userName,
      phone: result.phone,
      status: result.status,
      gender: result.gender,
      date_of_birth: result.dob,
      profile_image: result.profileImage,
      address: result.address,
      city: result.city,
      district: result.district,
      state: result.state,
      country: result.country,
      pin_code: result.pinCode,
      aadhar_number: result.aadharNumber,
      pan_number: result.panNumber,
      organization_id: result.organizationId,
      client_type: result.clientType,
      role: {
        id: roleRecord.id,
        name: roleRecord.name,
        slug: roleRecord.slug,
      },
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error creating client: ${error.message}`);
    throw error;
  }
};

export const getClientsRepo = async (context) => {
  const { req } = context;
  const { page = 1, size = 10, sort = "-createdAt" } = req.query;
  const organizationId = getOrganizationId(req.headers);
  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    const currentPage = parseInt(page);
    const perPage = parseInt(size);

    const skip = (currentPage - 1) * perPage;
    const take = perPage;

    const whereCondition = {
      organizationId,
      isClient: true,
      deletedAt: null,
      ...(isClient ? { id: userId } : {}),
    };

    const [clients, total] = await Promise.all([
      prisma.user.findMany({
        where: whereCondition,
        skip,
        take,
        orderBy:
          sort === "-createdAt" ? { createdAt: "desc" } : { createdAt: "asc" },
        select: {
          id: true,
          fullName: true,
          firstName: true,
          lastName: true,
          email: true,
          userName: true,
          phone: true,
          gender: true,
          dob: true,
          profileImage: true,
          address: true,
          city: true,
          district: true,
          state: true,
          country: true,
          pinCode: true,
          aadharNumber: true,
          panNumber: true,
          emailVerified: true,
          phoneVerified: true,
          clientType: true,
          status: true,
          organizationId: true,
          createdAt: true,
          updatedAt: true,
          roleUsers: {
            select: {
              role: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
      }),
      prisma.user.count({
        where: whereCondition,
      }),
    ]);

    const lastPage = Math.ceil(total / perPage);
    const baseUrl = req.baseUrl + req.path;
    const columns = {
      id: "ID",
      full_name: "FULL NAME",
      first_name: "FIRST NAME",
      last_name: "LAST NAME",
      user_name: "USERNAME",
      email: "EMAIL",
      phone: "PHONE",
      gender: "GENDER",
      dob: "DATE OF BIRTH",
      status: "STATUS",
      roles: "ROLES",
      role_id: "ROLE ID",
      role_name: "ROLE NAME",
      profile_image: "PROFILE IMAGE",
      address: "ADDRESS",
      city: "CITY",
      district: "DISTRICT",
      state: "STATE",
      country: "COUNTRY",
      pin_code: "PIN CODE",
      aadhar_number: "AADHAR NUMBER",
      pan_number: "PAN NUMBER",
      email_verified: "EMAIL VERIFIED",
      phone_verified: "PHONE VERIFIED",
      last_login_at: "LAST LOGIN AT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    const data = clients.map((client) => {
      const activeRole = client.roleUsers?.[0]?.role;
      return {
        id: client.id,
        full_name: client.fullName,
        first_name: client.firstName,
        last_name: client.lastName,
        user_name: client.userName,
        email: client.email,
        phone: client.phone,
        gender: client.gender,
        dob: client.dob,
        status: client.status,
        // roles: activeRole
        //   ? { id: activeRole.id, name: activeRole.name, slug: activeRole.slug }
        //   : null,
        role_id: activeRole.id,
        role_name: activeRole.slug,
        profile_image: client.profileImage,
        address: client.address,
        city: client.city,
        district: client.district,
        state: client.state,
        country: client.country,
        pin_code: client.pinCode,
        aadhar_number: client.aadharNumber,
        pan_number: client.panNumber,
        email_verified: client.emailVerified,
        phone_verified: client.phoneVerified,
        // client_type: client.clientType,
        organization_id: client.organizationId,
        last_login_at: null,
        created_at: client.createdAt,
        updated_at: client.updatedAt,
      };
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_VIEW,
      resourceType: "client",
      metadata: { page: currentPage, size: perPage, total },
    });

    return {
      pagination: {
        current_page: currentPage,
        per_page: perPage,
        total,
        last_page: lastPage,
        next_page_url:
          currentPage < lastPage
            ? `${baseUrl}?page=${currentPage + 1}&size=${perPage}`
            : null,
        prev_page_url:
          currentPage > 1
            ? `${baseUrl}?page=${currentPage - 1}&size=${perPage}`
            : null,
      },
      items: data,
      columns,
    };
  } catch (error) {
    throw error;
  }
};

export const getClientRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);

  try {
    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient && id !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only view your own client profile.",
      };
    }

    const client = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        isClient: true,
        deletedAt: null,
      },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        email: true,
        userName: true,
        phone: true,
        gender: true,
        dob: true,
        profileImage: true,
        address: true,
        city: true,
        district: true,
        state: true,
        country: true,
        pinCode: true,
        aadharNumber: true,
        panNumber: true,
        emailVerified: true,
        phoneVerified: true,
        clientType: true,
        status: true,
        organizationId: true,
        createdAt: true,
        updatedAt: true,
        roleUsers: {
          select: {
            role: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    });

    if (!client) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found",
      };
    }
    const activeRole = client.roleUsers?.[0]?.role;
    const clientData = {
      id: client.id,
      full_name: client.fullName,
      first_name: client.firstName,
      last_name: client.lastName,
      user_name: client.userName,
      email: client.email,
      phone: client.phone,
      gender: client.gender,
      dob: client.dob,
      status: client.status,
      role_id: activeRole.id,
      role_name: activeRole.slug,
      profile_image: client.profileImage,
      address: client.address,
      city: client.city,
      district: client.district,
      state: client.state,
      country: client.country,
      pin_code: client.pinCode,
      aadhar_number: client.aadharNumber,
      pan_number: client.panNumber,
      email_verified: client.emailVerified,
      phone_verified: client.phoneVerified,
      // client_type: client.clientType,
      organization_id: client.organizationId,
      last_login_at: null,
      created_at: client.createdAt,
      updated_at: client.updatedAt,
    };

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_VIEW,
      resourceType: "client",
      resourceId: client.id,
      metadata: { fullName: client.fullName, email: client.email },
    });

    return clientData;
  } catch (error) {
    console.log(`Error fetching client: ${error.message}`);
    throw error;
  }
};

export const updateClientRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const {
    full_name,
    first_name,
    last_name,
    email,
    user_name,
    phone,
    role,
    gender,
    status,
    date_of_birth,
    dob,
    profile_image,
    address,
    city,
    district,
    state,
    country,
    pin_code,
    aadhar_number,
    pan_number,
    client_type,
  } = req.body;
  const organizationId = getOrganizationId(req.headers);
  try {
    const { userId, isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient && id !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only update your own client profile.",
      };
    }

    if (isClient) {
      // Disallow updating role or status for client users
      delete req.body.role;
      delete req.body.status;
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        isClient: true,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found",
      };
    }

    if (email && email !== existing.email) {
      const emailExists = await prisma.user.findFirst({
        where: { email, id: { not: id } },
      });
      if (emailExists) {
        throw { status: HTTP_CONFLICT, message: "Email already exists" };
      }
    }

    if (user_name && user_name !== existing.userName) {
      const userNameExists = await prisma.user.findFirst({
        where: { userName: user_name, id: { not: id } },
      });
      if (userNameExists) {
        throw { status: HTTP_CONFLICT, message: "Username already exists" };
      }
    }

    if (phone && phone !== existing.phone) {
      const phoneExists = await prisma.user.findFirst({
        where: { phone, id: { not: id } },
      });
      if (phoneExists) {
        throw { status: HTTP_CONFLICT, message: "Phone already exists" };
      }
    }

    const updateData = {};
    if (full_name !== undefined) updateData.fullName = full_name;
    if (first_name !== undefined) updateData.firstName = first_name;
    if (last_name !== undefined) updateData.lastName = last_name || null;
    if (email !== undefined) updateData.email = email;
    if (user_name !== undefined) updateData.userName = user_name;
    if (phone !== undefined) updateData.phone = phone || null;
    if (gender !== undefined) updateData.gender = gender || null;
    if (status !== undefined) updateData.status = status;
    if (date_of_birth !== undefined || dob !== undefined) {
      const rawDob = date_of_birth || dob;
      updateData.dob = rawDob ? new Date(rawDob) : null;
    }
    if (profile_image !== undefined)
      updateData.profileImage = profile_image || null;
    if (address !== undefined) updateData.address = address || null;
    if (city !== undefined) updateData.city = city || null;
    if (district !== undefined) updateData.district = district || null;
    if (state !== undefined) updateData.state = state || null;
    if (country !== undefined) updateData.country = country || null;
    if (pin_code !== undefined) updateData.pinCode = pin_code || null;
    if (aadhar_number !== undefined)
      updateData.aadharNumber = aadhar_number || null;
    if (pan_number !== undefined) updateData.panNumber = pan_number || null;
    if (client_type !== undefined) updateData.clientType = client_type;

    // Handle role update if provided
    let roleRecord = null;
    if (role) {
      const roleName = role.trim();
      const roleSlug = slugBuilder(roleName);

      roleRecord = await prisma.role.findFirst({
        where: {
          organizationId,
          slug: roleSlug,
          deletedAt: null,
        },
      });

      if (!roleRecord) {
        roleRecord = await prisma.role.create({
          data: {
            name: roleName,
            slug: roleSlug,
            organizationId,
          },
        });
      }

      // Fetch tenant plan view permissions and sync
      const orgLicense = await prisma.organizationLicense.findFirst({
        where: {
          organizationId,
          status: "active",
          deletedAt: null,
        },
        include: {
          license: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      });

      const planPermissions =
        orgLicense?.license?.permissions?.map((p) => p.permission) || [];
      const viewPermissions = planPermissions.filter(
        (perm) => perm && perm.slug && /^view[-_]/i.test(perm.slug),
      );
      const viewPermissionIds = viewPermissions.map((perm) => perm.id);

      if (viewPermissionIds.length > 0) {
        await prisma.rolePermission.deleteMany({
          where: { roleId: roleRecord.id },
        });
        await prisma.rolePermission.createMany({
          data: viewPermissionIds.map((permissionId) => ({
            roleId: roleRecord.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }

      // Re-assign role to user
      await prisma.roleUser.deleteMany({
        where: { userId: id },
      });
      await prisma.roleUser.create({
        data: {
          userId: id,
          roleId: roleRecord.id,
        },
      });
    } else {
      // Fetch existing user role
      const userRole = await prisma.roleUser.findFirst({
        where: { userId: id },
        include: { role: true },
      });
      if (userRole) {
        roleRecord = userRole.role;
      }
    }

    const result = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_UPDATE,
      resourceType: "client",
      resourceId: result.id,
      metadata: {
        changes: {
          fullName: { old: existing.fullName, new: result.fullName },
          email: { old: existing.email, new: result.email },
          clientType: { old: existing.clientType, new: result.clientType },
          role: roleRecord?.name || null,
        },
      },
    });

    return {
      id: result.id,
      full_name: result.fullName,
      first_name: result.firstName,
      last_name: result.lastName,
      email: result.email,
      user_name: result.userName,
      phone: result.phone,
      status: result.status,
      gender: result.gender,
      date_of_birth: result.dob,
      profile_image: result.profileImage,
      address: result.address,
      city: result.city,
      district: result.district,
      state: result.state,
      country: result.country,
      pin_code: result.pinCode,
      aadhar_number: result.aadharNumber,
      pan_number: result.panNumber,
      organization_id: result.organizationId,
      client_type: result.clientType,
      role_id: roleRecord.id,
      role_name: roleRecord.slug,
      created_at: result.createdAt,
      updated_at: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error updating client: ${error.message}`);
    throw error;
  }
};

export const updateClientStatusRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { status } = req.body;
  const organizationId = getOrganizationId(req.headers);
  try {
    const { isClient } = await getCurrentUserClientStatus(
      req.headers,
      organizationId,
    );

    if (isClient) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients are not allowed to update client status.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        isClient: true,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found",
      };
    }

    if (existing.status === status) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `Client is already ${status}`,
      };
    }

    const result = await prisma.user.update({
      where: { id },
      data: { status },
      include: {
        roleUsers: {
          include: { role: true },
        },
      },
    });

    const activeRole = result.roleUsers?.[0]?.role;

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_UPDATE,
      resourceType: "client",
      resourceId: result.id,
      metadata: {
        oldStatus: existing.status,
        newStatus: status,
      },
    });

    return {
      id: result.id,
      full_name: result.fullName,
      first_name: result.firstName,
      last_name: result.lastName,
      email: result.email,
      user_name: result.userName,
      phone: result.phone,
      status: result.status,
      gender: result.gender,
      date_of_birth: result.dob,
      profile_image: result.profileImage,
      address: result.address,
      city: result.city,
      district: result.district,
      state: result.state,
      country: result.country,
      pin_code: result.pinCode,
      aadhar_number: result.aadharNumber,
      pan_number: result.panNumber,
      organization_id: result.organizationId,
      client_type: result.clientType,
      role_id: activeRole.id,
      role_name: activeRole.slug,
      created_at: result.createdAt,
      updated_at: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error updating client status: ${error.message}`);
    throw error;
  }
};

export const deleteClientRepo = async (context) => {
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
        message: "Clients are not allowed to delete client records.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        isClient: true,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found",
      };
    }

    await prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_DELETE,
      resourceType: "client",
      resourceId: id,
      metadata: { fullName: existing.fullName, email: existing.email },
    });

    return;
  } catch (error) {
    console.log(`Error deleting client: ${error.message}`);
    throw error;
  }
};

export const hardDeleteClientRepo = async (context) => {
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
        message: "Clients are not allowed to delete client records.",
      };
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        organizationId,
        isClient: true,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found",
      };
    }

    await prisma.user.delete({
      where: { id },
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CLIENT_DELETE,
      resourceType: "client",
      resourceId: id,
      metadata: { fullName: existing.fullName, email: existing.email },
    });

    return;
  } catch (error) {
    console.log(`Error hard deleting client: ${error.message}`);
    throw error;
  }
};
