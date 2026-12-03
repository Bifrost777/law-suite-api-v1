import prisma from "../config/prismaClient.js";
import { slugBuilder } from "../utils/commonUtils.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";


/**
 * Create a new system-wide permission (super admin only)
 */
export const createPermissionRepo = async (context) => {
  const { name, slug: customSlug, description } = context.req.body;

  try {
    const slug = customSlug || slugBuilder(name);
    // Check slug uniqueness
    const existingPermission = await prisma.permission.findUnique({
      where: { slug },
    });
    if (existingPermission) {
      throw {
        status: HTTP_CONFLICT,
        message: `Permission with slug '${slug}' already exists.`,
      };
    }
    const permission = await prisma.permission.create({
      data: {
        name,
        slug,
        description: description || null,
      },
    });

    await createAuditLog(context, {
      action: "permission-create",
      resourceType: "permission",
      resourceId: permission.id,
      metadata: {
        name: permission.name,
        slug: permission.slug,
      },
    });

    return {
      id: permission.id,
      name: permission.name,
      slug: permission.slug,
      description: permission.description,
    };
  } catch (error) {
    console.error("Error creating permission:", error);
    throw error;
  }
};

/**
 * List all system permissions (paginated)
 */
export const getPermissionsRepo = async (context) => {
  const { req } = context;
  let { page, size, sort, status } = req.query || {};

  page = parseInt(page) || 1;
  size = parseInt(size) || 50;

  const sortFieldMap = {
    id: "id",
    name: "name",
    slug: "slug",
    created_at: "createdAt",
    updated_at: "updatedAt",
  };

  let orderBy = { id: "asc" };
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

  try {
    const where = status ? { status } : {};

    const [items, total] = await Promise.all([
      prisma.permission.findMany({
        where,
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.permission.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      if (sort) params.set("sort", sort);
      if (status) params.set("status", status);
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      name: "PERMISSION NAME",
      slug: "SLUG",
      description: "DESCRIPTION",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!items || items.length === 0) {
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

    const transformed = items.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.deletedAt ? null : p.description,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
      deleted_at: p.deletedAt,
    }));

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.PERMISSION_VIEW,
      resourceType: "permission",
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: transformed,
      columns,
    };
  } catch (error) {
    console.error("Error getting permissions:", error);
    throw error;
  }
};
