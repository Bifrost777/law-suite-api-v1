import prisma from "../config/prismaClient.js";
import { HTTP_NOT_FOUND, HTTP_CONFLICT, HTTP_BAD_REQUEST, AUDIT_ACTIONS } from "../utils/constants.js";
import { getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


/**
 * Create a plan
 */
export const createLicense = async (context) => {
  const { req } = context;
  const {
    name,
    description = null,
    status = "active",
    monthly_cost,
    yearly_cost,
    permission_ids = [],
  } = req.body;

  try {
    const userId = await getUserId(req.headers);

    const user = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      throw {
        status: HTTP_UNAUTHORIZED,
        message: "Invalid user"
      };
    }
    // Unique name check
    const existingPlan = await prisma.license.findFirst({
      where: {
        name: name.trim(),
        deletedAt: null,
      },
    });
    if (existingPlan) {
      throw { status: HTTP_CONFLICT, message: `Plan '${name}' already exist.` };
    }
    // Validate permissions
    if (permission_ids.length) {
      const found = await prisma.permission.findMany({
        where: { id: { in: permission_ids } },
        select: { id: true },
      });
      const missing = permission_ids.filter(
        (id) => !found.some((f) => f.id === id)
      );
      if (missing.length) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid permission_ids: ${missing.join(", ")}`,
        };
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const plan = await tx.license.create({
        data: {
          name: name.trim(),
          status,
          description,
          monthlyCost: monthly_cost,
          yearlyCost: yearly_cost,
          createdBy: {
            connect: { id: userId },
          },
          permissions:
            permission_ids.length > 0
              ? {
                create: permission_ids.map((pid) => ({
                  permission: { connect: { id: pid } },
                })),
              }
              : undefined,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
          permissions: { include: { permission: true } },
        },
      });

      return plan;
    });

    const formattedResponse = {
      id: created.id,
      name: created.name,
      status: created.status,
      description: created.description,
      monthly_cost: Number(created.monthlyCost).toFixed(2),
      yearly_cost: Number(created.yearlyCost).toFixed(2),
      permissions: created.permissions.map((pp) => ({
        id: pp.permission.id,
        name: pp.permission.name,
        description: pp.permission.description,
      })),
      created_at: created.createdAt,
      updated_at: created.updatedAt,
      created_by: created.createdBy.fullName,
    };
    await createAuditLog(context, {
      userId,
      action: "license-create",
      resourceType: "license",
      resourceId: created.id,
      metadata: {
        name: created.name,
        permission_ids,
      },
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.LICENSE_CREATE,
      resourceType: "license",
      resourceId: created.id,
      metadata: { name: created.name },
    });

    return formattedResponse;
  } catch (e) {
    console.log(`Error adding Plan: ${e.message}`);
    throw e;
  }
};

/**
 * To get a plans
 */
export const getLicenses = async (context) => {
  const { req, res } = context;
  try {
    let { page, size, sort, status } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      name: "name",
      status: "status",
      monthly_cost: "monthlyCost",
      yearly_cost: "yearlyCost",
      description: "description",
      created_at: "createdAt",
      updated_at: "updatedAt",
      created_by: "createdBy"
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
    const where = {
      deletedAt: null,
      ...(status && { status }),
    };

    const totalPlans = await prisma.license.count({ where });

    const plans = await prisma.license.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        },
        permissions: { include: { permission: true } },
      },
    });

    const lastPage = Math.ceil(totalPlans / size);
    const nextPageUrl =
      page < lastPage
        ? `?page=${page + 1}&size=${size}&sort=${sort || "-created_at"}${status ? `&status=${status}` : ""
        }`
        : null;
    const prevPageUrl =
      page > 1
        ? `?page=${page - 1}&size=${size}&sort=${sort || "-created_at"}${status ? `&status=${status}` : ""
        }`
        : null;

    const columns = {
      id: "ID",
      name: "PLAN NAME",
      description: "DESCRIPTION",
      monthly_cost: "MONTHLY COST",
      yearly_cost: "YEARLY COST",
      status: "STATUS",
      permissions: "PERMISSIONS",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      created_by: "CREATED BY"
    };
    
    if (!plans || plans.length === 0) {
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

    const transformed = plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      status: plan.status,
      monthly_cost: Number(plan.monthlyCost).toFixed(2),
      yearly_cost: Number(plan.yearlyCost).toFixed(2),
      permissions: plan.permissions.map((pp) => ({
        id: pp.permission.id,
        name: pp.permission.name,
        slug: pp.permission.slug,
        description: pp.permission.description,
      })),
      created_at: plan.createdAt,
      updated_at: plan.updatedAt ?? null,
      created_by: plan.createdBy?.fullName || "-"
    }));

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalPlans,
        last_page: lastPage,
        next_page_url: nextPageUrl,
        prev_page_url: prevPageUrl,
      },
      items: transformed,
      columns,
    };
  } catch (e) {
    console.log(`Error getting Plans: ${e.message}`);
    throw e;
  }
};

/**
 * To get plan
 */
export const getLicense = async (context) => {
  const { req, res } = context;
  const id = Number(req.params.id);
  if (!id) {
    throw { status: HTTP_BAD_REQUEST, message: "Invalid license id." };
  }

  try {
    const plan = await prisma.license.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        },
        permissions: { include: { permission: true } },
      },
    });

    if (!plan) {
      throw { status: HTTP_NOT_FOUND, message: `Plan not found.` };
    }

    const formattedResponse = {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      status: plan.status,
      monthly_cost: Number(plan.monthlyCost).toFixed(2),
      yearly_cost: Number(plan.yearlyCost).toFixed(2),
      permissions: plan.permissions.map((pp) => ({
        id: pp.permission.id,
        name: pp.permission.name,
        slug: pp.permission.slug,
        description: pp.permission.description,
      })),
      created_at: plan.createdAt,
      updated_at: plan.updatedAt,
      created_by: plan.createdBy?.fullName || "-"
    };

    return formattedResponse;
  } catch (e) {
    console.log(`Error getting Plan: ${e.message}`);
    throw e;
  }
};

/**
 * To update a plan
 */
export const updateLicense = async (context) => {
  const { req, res } = context;
  const id = Number(req.params.id);
  if (!id) {
    throw { status: HTTP_BAD_REQUEST, message: "Invalid license id." };
  }
  const { name, description, status, monthly_cost, yearly_cost, permission_ids } = req.body;
  try {

    const existing = await prisma.license.findUnique({ where: { id } });
    if (!existing) {
      throw { status: HTTP_NOT_FOUND, message: `Plan not found.` };
    }

    if (name && name !== existing.name) {
      const dup = await prisma.license.findFirst({
        where: {
          name: name.trim(),
          deletedAt: null,
          NOT: { id },
        },
      });
      if (dup && dup.id !== id) {
        throw { status: HTTP_CONFLICT, message: `Plan '${name}' already exist.` };
      }
    }

    const finalMonthly = monthly_cost ?? existing.monthlyCost;
    const finalYearly = yearly_cost ?? existing.yearlyCost;

    if (Number(finalYearly) <= Number(finalMonthly)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Yearly cost must be greater than monthly cost.",
      };
    }

    let addedPermissionIds = [];
    let removedPermissionIds = [];
    if (Array.isArray(permission_ids)) {
      const found = await prisma.permission.findMany({
        where: { id: { in: permission_ids } },
        select: { id: true },
      });
      const foundIds = new Set(found.map(f => f.id));
      const missing = permission_ids.filter(pid => !foundIds.has(pid));
      if (missing.length) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid permission_ids: ${missing.join(", ")}`,
        };
      }

      const existingPlanPermissions = await prisma.planPermission.findMany({
        where: { licenseId: id },
        select: { permissionId: true },
      });
      const existingPermissionIds = existingPlanPermissions.map(p => p.permissionId);
      addedPermissionIds = permission_ids.filter(pid => !existingPermissionIds.includes(pid));
      removedPermissionIds = existingPermissionIds.filter(pid => !permission_ids.includes(pid));
    }

    const updated = await prisma.$transaction(async (tx) => {
      // update plan details
      await tx.license.update({
        where: { id },
        data: {
          name: name ?? undefined,
          description: description ?? undefined,
          status: status ?? undefined,
          monthlyCost: finalMonthly,
          yearlyCost: finalYearly,
        },
      });
      // replace permissions if provided
      if (Array.isArray(permission_ids)) {
        await tx.planPermission.deleteMany({ where: { licenseId: id } });
        if (permission_ids.length) {
          await tx.planPermission.createMany({
            data: permission_ids.map((pid) => ({
              licenseId: id,
              permissionId: pid,
            })),
          });
        }

        // Sync changes to existing active tenant organizations subscribed to this plan
        const activeOrgLicenses = await tx.organizationLicense.findMany({
          where: { licenseId: id, status: "active", deletedAt: null },
          select: { organizationId: true },
        });
        const activeSubscriptions = await tx.subscription.findMany({
          where: { licenseId: id, status: "active", deletedAt: null },
          select: { organizationId: true },
        });
        const affectedOrgIds = [
          ...new Set([
            ...activeOrgLicenses.map((ol) => ol.organizationId),
            ...activeSubscriptions.map((sub) => sub.organizationId),
          ]),
        ];

        if (affectedOrgIds.length > 0) {
          // 1. Automatically grant newly added permissions to the default 'Admin' role of subscribed organizations
          if (addedPermissionIds.length > 0) {
            const adminRoles = await tx.role.findMany({
              where: {
                organizationId: { in: affectedOrgIds },
                slug: "admin",
                isGlobal: false,
                deletedAt: null,
              },
              select: { id: true },
            });
            if (adminRoles.length > 0) {
              const newRolePermissionData = [];
              for (const role of adminRoles) {
                for (const pid of addedPermissionIds) {
                  newRolePermissionData.push({
                    roleId: role.id,
                    permissionId: pid,
                  });
                }
              }
              await tx.rolePermission.createMany({
                data: newRolePermissionData,
                skipDuplicates: true,
              });
            }
          }

          // 2. Automatically revoke removed permissions from ALL roles within subscribed organizations
          if (removedPermissionIds.length > 0) {
            const allOrgRoles = await tx.role.findMany({
              where: {
                organizationId: { in: affectedOrgIds },
                deletedAt: null,
              },
              select: { id: true },
            });
            const orgRoleIds = allOrgRoles.map((r) => r.id);
            if (orgRoleIds.length > 0) {
              await tx.rolePermission.deleteMany({
                where: {
                  roleId: { in: orgRoleIds },
                  permissionId: { in: removedPermissionIds },
                },
              });
            }
          }
        }
      }
      return tx.license.findUnique({
        where: { id },
        include: {
          createdBy: {
            select: {
              id: true, fullName: true
            }
          },
          permissions: { include: { permission: true } },
        },
      });
    });
    const formattedResponse = {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      status: updated.status,
      monthly_cost: Number(updated.monthlyCost).toFixed(2),
      yearly_cost: Number(updated.yearlyCost).toFixed(2),
      permissions: updated.permissions.map((pp) => ({
        id: pp.permission.id,
        name: pp.permission.name,
        slug: pp.permission.slug,
        description: pp.permission.description,
      })),
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
      created_by: updated.createdBy?.fullName || "-"
    };
    await createAuditLog(context, {
      action: "license-update",
      resourceType: "license",
      resourceId: updated.id,
      metadata: {
        name: updated.name,
        permission_ids: permission_ids || undefined,
      },
    });

    return formattedResponse;
  } catch (e) {
    console.log(`Error updating Plan: ${e.message}`);
    throw e;
  }
};

/**
 * To delete plan
 */
export const deleteLicense = async (context) => {
  const { req, res } = context;
  const id = Number(req.params.id);
  if (!id) {
    throw { status: HTTP_NOT_FOUND, message: "Invalid plan id." };
  }
  try {
    const existing = await prisma.license.findUnique({ where: { id } });
    if (!existing) {
      throw { status: HTTP_NOT_FOUND, message: `Plan not found.` };
    }

    const license = await prisma.$transaction(async (tx) => {
      await tx.planPermission.deleteMany({ where: { licenseId: id } });
      return tx.license.update({
        where: { id },
        data: { deletedAt: new Date() },
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true
            }
          }
        }
      });;
    });

    const formattedResponse = {
      id: license.id,
      name: license.name,
      description: license.description,
      status: license.status,
      monthly_cost: Number(license.monthlyCost).toFixed(2),
      yearly_cost: Number(license.yearlyCost).toFixed(2),
      created_at: license.createdAt,
      updated_at: license.updatedAt,
      created_by: license.createdBy?.fullName || "-"
    };
    await createAuditLog(context, {
      action: "license-delete",
      resourceType: "license",
      resourceId: license.id,
      metadata: {
        name: license.name,
      },
    });

    return formattedResponse;
  } catch (e) {
    console.log(`Error deleting Plan: ${e.message}`);
    throw e;
  }
};
