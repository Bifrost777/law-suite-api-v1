import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { slugBuilder } from "../utils/commonUtils.js";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


const getActiveOrgLicense = async (organizationId) => {
  if (!organizationId) return null;

  const orgLicense = await prisma.organizationLicense.findFirst({
    where: {
      organizationId,
      status: "active",
      deletedAt: null,
    },
    include: {
      license: {
        select: { id: true, name: true },
      },
    },
  });

  if (orgLicense?.license) {
    return orgLicense.license;
  }

  const activeSub = await prisma.subscription.findFirst({
    where: {
      organizationId,
      status: "active",
      deletedAt: null,
    },
    include: {
      license: {
        select: { id: true, name: true },
      },
    },
  });

  return activeSub?.license || null;
};

// create a role
export const createRole = async (context) => {
  try {
    const { req } = context;
    const { name, license_id, permissions } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    const permissionIds = permissions || [];
    const licenseId = license_id;

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization is required.",
      };
    }

    const organization = await prisma.organization.findFirst({
      where: { id: organizationId },
    });

    if (!organization) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    if (licenseId !== undefined && licenseId !== null) {
      const id = Number(licenseId);

      if (isNaN(id)) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid license_id",
        };
      }

      const license = await prisma.license.findFirst({
        where: { id, deletedAt: null },
      });

      if (!license) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "License not found.",
        };
      }
    }

    const slug = slugBuilder(name);
    if (slug === "admin") {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "The 'admin' role is reserved and cannot be created.",
      };
    }

    const existingRole = await prisma.role.findFirst({
      where: {
        name,
        organizationId,
        isGlobal: false,
        deletedAt: null,
      },
    });

    if (existingRole) {
      throw {
        status: HTTP_CONFLICT,
        message: "Role with this name already exists.",
      };
    }
    if (!licenseId && permissionIds.length > 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Permissions require a valid license.",
      };
    }

    let validPermissionIds = [];

    if (licenseId !== undefined && licenseId !== null) {
      const validPermissions = await prisma.planPermission.findMany({
        where: { licenseId },
        select: { permissionId: true },
      });

      validPermissionIds = validPermissions.map((p) => p.permissionId);
    }

    if (
      licenseId !== undefined &&
      licenseId !== null &&
      permissionIds.length > 0
    ) {
      const invalidPermissions = permissionIds.filter(
        (id) => !validPermissionIds.includes(id),
      );

      if (invalidPermissions.length > 0) {
        const invalidPermissionNames = await prisma.permission.findMany({
          where: { id: { in: invalidPermissions } },
          select: { name: true },
        });

        const invalidNames = invalidPermissionNames.map((p) => p.name);

        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid permissions: ${invalidNames.join(", ")}`,
        };
      }
    }

    const role = await prisma.$transaction(async (tx) => {
      const roles = await tx.role.findMany({
        where: { organizationId },
        include: {
          rolePermissions: {
            select: { permissionId: true },
          },
        },
      });

      const sortedNewPermissions = [...permissionIds].sort();

      for (const existingRole of roles) {
        const existing = existingRole.rolePermissions
          .map((rp) => rp.permissionId)
          .sort();

        const isSame =
          existing.length === sortedNewPermissions.length &&
          existing.every((val, i) => val === sortedNewPermissions[i]);

        if (isSame) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: "Role with same permissions already exists.",
          };
        }
      }

      const createdRole = await tx.role.create({
        data: {
          name,
          slug,
          organizationId,
          licenseId: licenseId ? Number(licenseId) : null,
          createdById: userId || null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          license: { select: { id: true, name: true } },
        },
      });

      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId: createdRole.id,
            permissionId,
          })),
        });
      }

      return createdRole;
    });
    const permissionsData =
      permissionIds.length > 0
        ? await prisma.permission.findMany({
            where: { id: { in: permissionIds } },
            select: { id: true, name: true, slug: true },
          })
        : [];
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.ROLE_CREATE,
      resourceType: "role",
      resourceId: role.id,
      metadata: {
        name: role.name,
        slug: role.slug,
      },
    });

    let licenseIdResp = role.licenseId;
    let licenseNameResp = role.license?.name || null;

    if (!licenseIdResp) {
      const activeLicense = await getActiveOrgLicense(organizationId);
      if (activeLicense) {
        licenseIdResp = activeLicense.id;
        licenseNameResp = activeLicense.name;
      }
    }

    const formattedResponse = {
      id: role.id,
      name: role.name,
      slug: role.slug,
      license_id: licenseIdResp,
      license_name: licenseNameResp,
      organization_id: role.organizationId,
      permissions: permissionsData,
      created_at: role.createdAt,
      updated_at: role.updatedAt,
      created_by: role.createdBy?.fullName || "-",
    };
    return formattedResponse;
  } catch (error) {
    console.error("Error creating role:", error);
    throw error;
  }
};

// To get a roles
export const getRoles = async (context) => {
  const { req, res } = context;
  try {
    let { page, size, sort, status } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    const role = await getRole(req.headers);
    let where = {
      deletedAt: null,
    };

    if (role !== "super-admin") {
      if (!organizationId) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Organization context is required.",
        };
      }
      where.organizationId = organizationId;
    }

    // sorting stays same
    const sortFieldMap = {
      id: "id",
      name: "name",
      slug: "slug",
      license_id: "licenseId",
      license_name: "license.name",
      organization_id: "organizationId",
      permissions: "rolePermissions.permission.name",
      created_at: "createdAt",
      updated_at: "updatedAt",
      created_by: "createdBy",
    };

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }
    const totalRoles = await prisma.role.count({ where });

    const roles = await prisma.role.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        license: {
          select: {
            id: true,
            name: true,
          },
        },
        rolePermissions: {
          select: {
            permission: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    const lastPage = Math.ceil(totalRoles / size);
    const nextPageUrl =
      page < lastPage
        ? `?page=${page + 1}&size=${size}&sort=${sort || "-created_at"}`
        : null;
    const prevPageUrl =
      page > 1
        ? `?page=${page - 1}&size=${size}&sort=${sort || "-created_at"}`
        : null;

    const columns = {
      id: "ID",
      name: "ROLE NAME",
      slug: "SLUG",
      organization_id: "ORGANIZATION ID",
      license_id: "LICENSE ID",
      license_name: "LICENSE NAME",
      permissions: "PERMISSIONS",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      created_by: "CREATED BY",
    };

    if (!roles || roles.length === 0) {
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

    const activeLicense = organizationId
      ? await getActiveOrgLicense(organizationId)
      : null;

    const transformedRoles = roles.map((role) => {
      const licenseId =
        role.licenseId || (activeLicense ? activeLicense.id : null);
      const licenseName =
        role.license?.name || (activeLicense ? activeLicense.name : null);

      return {
        id: role.id,
        name: role.name,
        slug: role.slug,
        license_id: licenseId,
        license_name: licenseName,
        permissions: role.rolePermissions
          .map((rp) => rp.permission?.name)
          .filter(Boolean),
        organization_id: role.organizationId,
        created_at: role.createdAt,
        updated_at: role.updatedAt ?? null,
        created_by: role.createdBy?.fullName || "-",
      };
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.ROLE_VIEW,
      resourceType: "role",
      metadata: { page, size, total: totalRoles },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalRoles,
        last_page: lastPage,
        next_page_url: nextPageUrl,
        prev_page_url: prevPageUrl,
      },
      items: transformedRoles,
      columns,
    };
  } catch (error) {
    console.error("Error getting roles:", error);
    throw error;
  }
};

// To get a specific role
export const getSpecificRole = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;

    const organizationId = await getOrganizationId(req.headers);
    const userRole = await getRole(req.headers);

    const roleId = parseInt(req.params.id, 10);

    if (!roleId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Invalid role id",
      };
    }

    let where = { id: roleId };
    // apply org filter only for non-super-admin
    if (userRole !== "super-admin") {
      if (!organizationId) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Organization context is required.",
        };
      }

      where.organizationId = organizationId;
    }

    const roleData = await prisma.role.findFirst({
      where,
      include: {
        license: {
          select: { id: true, name: true },
        },
        createdBy: {
          select: { id: true, fullName: true },
        },
        rolePermissions: {
          include: {
            permission: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
      },
    });

    if (!roleData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Role not found.",
      };
    }
    let licenseId = roleData.licenseId;
    let licenseName = roleData.license?.name || null;

    if (!licenseId) {
      const activeLicense = await getActiveOrgLicense(
        roleData.organizationId || organizationId,
      );
      if (activeLicense) {
        licenseId = activeLicense.id;
        licenseName = activeLicense.name;
      }
    }

    const formattedResponse = {
      id: roleData.id,
      name: roleData.name,
      slug: roleData.slug,
      license_id: licenseId,
      license_name: licenseName,
      permissions: roleData.rolePermissions.map((rp) => ({
        id: rp.permission?.id,
        name: rp.permission?.name,
        slug: rp.permission?.slug,
      })),
      organization_id: roleData.organizationId,
      created_at: roleData.createdAt,
      updated_at: roleData.updatedAt ?? null,
      created_by: roleData.createdBy?.fullName || "-",
    };

    return formattedResponse;
  } catch (e) {
    console.log(`Error getting role: ${e.message}`);
    throw e;
  }
};

// To update a role
export const updateRole = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;

    const { name, license_id, permissions } = req.body;
    const organizationId = await getOrganizationId(req.headers);
    const userId = await getUserId(req.headers);

    const roleId = parseInt(id, 10);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const permissionIds = Array.isArray(permissions) ? permissions : [];
    const licenseId = license_id;

    const existingRole = await prisma.role.findFirst({
      where: {
        id: roleId,
        organizationId,
        isGlobal: false,
        deletedAt: null,
      },
    });

    if (!existingRole) {
      throw { status: HTTP_NOT_FOUND, message: "Role not found" };
    }

    const duplicateRole = await prisma.role.findFirst({
      where: {
        organizationId,
        name: name ?? existingRole.name,
        deletedAt: null,
        NOT: { id: roleId },
      },
    });

    if (duplicateRole) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `A role with the name "${name}" already exists. Please choose a different name.`,
      };
    }

    let validPermissionIds = [];

    if (licenseId) {
      const license = await prisma.license.findFirst({
        where: { id: Number(licenseId), deletedAt: null },
      });

      if (!license) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "License not found.",
        };
      }
      const validPermissions = await prisma.planPermission.findMany({
        where: { licenseId },
        select: { permissionId: true },
      });

      validPermissionIds = validPermissions.map((p) => p.permissionId);

      const invalidPermissions = permissionIds.filter(
        (id) => !validPermissionIds.includes(id),
      );
      if (invalidPermissions.length > 0) {
        const invalidPermissionNames = await prisma.permission.findMany({
          where: { id: { in: invalidPermissions } },
          select: { name: true },
        });

        const invalidNames = invalidPermissionNames.map((p) => p.name);

        throw {
          status: HTTP_BAD_REQUEST,
          message: `Please use license matching with the provided permissions. Invalid permissions provided: ${invalidNames.join(", ")}.`,
        };
      }
    }

    if (!licenseId && permissionIds.length > 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Permissions require a valid license.",
      };
    }
    const role = await prisma.$transaction(async (tx) => {
      const roles = await tx.role.findMany({
        where: { organizationId },
        include: {
          rolePermissions: {
            select: { permissionId: true },
          },
        },
      });

      const sortedNewPermissions = [...permissionIds].sort();

      for (const existingRole of roles) {
        if (existingRole.id === roleId) continue;
        const existing = existingRole.rolePermissions
          .map((rp) => rp.permissionId)
          .sort();

        const isSame =
          existing.length === sortedNewPermissions.length &&
          existing.every((val, i) => val === sortedNewPermissions[i]);

        if (isSame) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: "Role with same permissions already exists.",
          };
        }
      }
      const slug = slugBuilder(name);

      const updateRole = await tx.role.update({
        where: { id: roleId },
        data: {
          name,
          slug,
          organizationId,
          licenseId: licenseId ? Number(licenseId) : null,
          createdById: userId || null,
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          license: { select: { id: true, name: true } },
        },
      });
      await tx.rolePermission.deleteMany({
        where: { roleId },
      });
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId,
            permissionId,
          })),
        });
      }

      return updateRole;
    });
    const permissionsData =
      permissionIds.length > 0
        ? await prisma.permission.findMany({
            where: { id: { in: permissionIds } },
            select: { id: true, name: true, slug: true },
          })
        : [];

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.ROLE_UPDATE,
      resourceType: "role",
      resourceId: role.id,
      metadata: {
        name: role.name,
        slug: role.slug,
      },
    });

    let licenseIdResp = role.licenseId;
    let licenseNameResp = role.license?.name || null;

    if (!licenseIdResp) {
      const activeLicense = await getActiveOrgLicense(organizationId);
      if (activeLicense) {
        licenseIdResp = activeLicense.id;
        licenseNameResp = activeLicense.name;
      }
    }

    const formattedResponse = {
      id: role.id,
      name: role.name,
      slug: role.slug,
      license_id: licenseIdResp,
      license_name: licenseNameResp,
      organization_id: role.organizationId,
      permissions: permissionsData,
      created_at: role.createdAt,
      updated_at: role.updatedAt,
      created_by: role.createdBy?.fullName || "-",
    };
    return formattedResponse;
  } catch (error) {
    console.error("Error updating role:", error);
    throw error;
  }
};

// To delete a role
export const deleteRole = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = await getOrganizationId(req.headers);
  const roleId = parseInt(id, 10);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingRole = await prisma.role.findFirst({
      where: {
        id: roleId,
        organizationId,
        deletedAt: null,
      },
      include: {
        roleUsers: true,
      },
    });

    if (!existingRole) {
      throw { status: HTTP_NOT_FOUND, message: "Role not found" };
    }

    if (existingRole.slug === "admin") {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "The 'admin' role is reserved and cannot be deleted.",
      };
    }

    if ((existingRole.roleUsers?.length ?? 0) > 0) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Role is assigned to users and cannot be deleted.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });

      await tx.role.update({
        where: { id: roleId },
        data: { deletedAt: new Date() },
      });
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.ROLE_DELETE,
      resourceType: "role",
      resourceId: roleId,
      metadata: {
        name: existingRole.name,
        slug: existingRole.slug,
      },
    });

    return "";
  } catch (error) {
    console.error("Error deleting role:", error);
    throw error;
  }
};

export const getPlanPermissionsByOrganization = async (context) => {
  const { req } = context;
  const organizationId = await getOrganizationId(req.headers);

  const role = await getRole(req.headers);
  try {
    const orgLicense = await prisma.organizationLicense.findFirst({
      where: {
        organizationId,
        status: "active",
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
    if (!orgLicense) {
      return [];
    }
    const permissions = orgLicense.license.permissions.map((p) => p.permission);
    return permissions;
  } catch (error) {
    console.error("Error getting permissions:", error);
    throw error;
  }
};

export const assignPermissions = async (context) => {
  const { req } = context;
  const { id: rawId } = req.params;
  const id = Number(rawId);
  const { permission_ids } = req.body;
  const organizationId = await getOrganizationId(req.headers);

  if (!organizationId) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "Organization context is required.",
    };
  }

  try {
    const role = await prisma.role.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!role) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Role not found.",
      };
    }
    const validPermissions = await prisma.permission.findMany({
      where: {
        id: { in: permission_ids },
      },
      select: { id: true },
    });

    if (validPermissions.length !== permission_ids.length) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "One or more permission IDs are invalid.",
      };
    }
    const orgLicense = await prisma.organizationLicense.findFirst({
      where: {
        organizationId,
        status: "active",
      },
      include: {
        license: {
          include: {
            permissions: {
              select: {
                permissionId: true,
              },
            },
          },
        },
      },
    });

    if (!orgLicense) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "No active plan found for this organization.",
      };
    }
    const allowedPermissionIds = orgLicense.license.permissions.map(
      (p) => p.permissionId,
    );
    const invalidPermissions = permission_ids.filter(
      (id) => !allowedPermissionIds.includes(id),
    );

    if (invalidPermissions.length > 0) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Some permissions are not allowed by the current plan.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({
        where: { roleId: id },
      });

      const rolePermissions = permission_ids.map((permId) => ({
        roleId: id,
        permissionId: permId,
      }));

      await tx.rolePermission.createMany({
        data: rolePermissions,
      });
    });

    const updatedPermissions = await prisma.rolePermission.findMany({
      where: { roleId: id },
      include: { permission: true },
    });

    const permissions = updatedPermissions.map((rp) => ({
      id: rp.permission.id,
      name: rp.permission.name,
      slug: rp.permission.slug,
    }));

    await createAuditLog(context, {
      organizationId,
      action: "role-assign-permissions",
      resourceType: "role",
      resourceId: role.id,
      metadata: {
        permission_ids,
      },
    });

    return {
      id: role.id,
      name: role.name,
      permissions,
    };
  } catch (error) {
    console.error("Error assigning permissions:", error);
    throw error;
  }
};
export const getRolePermissionsRepo = async (context) => {
  const { req } = context;
  const { id: rawId } = req.params;
  const organizationId = await getOrganizationId(req.headers);
  const id = Number(rawId);
  if (!organizationId) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "Organization context is required.",
    };
  }

  try {
    const role = await prisma.role.findFirst({
      where: {
        id,
        organizationId: organizationId,
      },
    });

    if (!role) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Role not found.",
      };
    }

    const rolePermissions = await prisma.rolePermission.findMany({
      where: { roleId: id },
      include: { permission: true },
    });

    const permissions = rolePermissions.map((rp) => ({
      id: rp.permission.id,
      name: rp.permission.name,
      slug: rp.permission.slug,
      description: rp.permission.description,
    }));

    return {
      id: role.id,
      name: role.name,
      permissions,
    };
  } catch (error) {
    console.error("Error getting role permissions:", error);
    throw error;
  }
};
