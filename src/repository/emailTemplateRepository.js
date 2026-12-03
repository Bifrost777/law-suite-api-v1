import prisma from "../config/prismaClient.js";
import {
  HTTP_NOT_FOUND,
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { DEFAULT_EMAIL_TEMPLATES } from "../utils/defaultEmailTemplates.js";


/**
 * Validate that a user exists before using it as a foreign key.
 */
const resolveValidUserId = async (userId) => {
  if (!userId) return null;
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user ? user.id : null;
  } catch {
    return null;
  }
};

/**
 * Seed default email templates for an organization if they do not exist.
 *
 * @param {string} organizationId
 * @param {string|null} [createdById=null]
 * @returns {Promise<void>}
 */
export const seedDefaultTemplatesForOrg = async (organizationId, createdById = null) => {
  if (!organizationId) return;

  const validCreatedById = await resolveValidUserId(createdById);

  for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
    const existing = await prisma.organizationEmailTemplate.findFirst({
      where: {
        organizationId,
        type: tpl.type,
        deletedAt: null,
      },
    });

    if (!existing) {
      await prisma.organizationEmailTemplate.create({
        data: {
          organizationId,
          type: tpl.type,
          name: tpl.name,
          subject: tpl.subject,
          body: tpl.body,
          isEnabled: true,
          createdById: validCreatedById,
        },
      });
    }
  }
};

/**
 * List all email templates for the organization following the standardized getCases pattern.
 * Automatically seeds default templates if the organization has none.
 */
export const listOrgEmailTemplatesRepo = async (context) => {
  const { req } = context;
  try {
    // 1. Destructure request query inputs
    let {
      page,
      size,
      limit,
      sort,
      type,
      isEnabled,
      search,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size || limit) || 10;
    const skip = (page - 1) * size;

    // 2. Sort field map (snake_case API -> camelCase Prisma field)
    const sortFieldMap = {
      id: "id",
      type: "type",
      name: "name",
      subject: "subject",
      status: "isEnabled",
      is_enabled: "isEnabled",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    // 3. Auth / organization context validation
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    // Check count of active templates; auto-seed defaults if zero
    const count = await prisma.organizationEmailTemplate.count({
      where: { organizationId, deletedAt: null },
    });

    if (count === 0) {
      const currentUserId = await getUserId(req.headers);
      await seedDefaultTemplatesForOrg(organizationId, currentUserId);
    }

    // 4. Dynamic OrderBy with validation
    let orderBy = { createdAt: "asc" };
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

    // 5. Where clause
    const where = {
      organizationId,
      deletedAt: null,
    };

    if (type) {
      where.type = type;
    }

    if (isEnabled !== undefined && isEnabled !== "") {
      where.isEnabled = isEnabled === "true" || isEnabled === true;
    }

    if (search && search.trim()) {
      const queryStr = search.trim();
      where.OR = [
        { name: { contains: queryStr, mode: "insensitive" } },
        { subject: { contains: queryStr, mode: "insensitive" } },
      ];
    }

    // 6. Count first
    const total = await prisma.organizationEmailTemplate.count({ where });

    // 7. Fetch records with relations
    const records = await prisma.organizationEmailTemplate.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            tenant: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "created_at");
      if (type) params.set("type", type);
      if (isEnabled !== undefined && isEnabled !== "") params.set("isEnabled", isEnabled);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      type: "TYPE",
      name: "NAME",
      status: "STATUS",
      subject: "SUBJECT",
      body: "BODY",
      tenant: "TENANT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      actions: "ACTIONS",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_VIEW,
      resourceType: "email-template",
      resourceId: organizationId,
    });

    // 8. Handle empty results
    if (!records || records.length === 0) {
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

    // 9. Transform to API shape
    const items = records.map((r) => ({
      id: r.id,
      type: r.type,
      name: r.name,
      status: r.isEnabled,
      is_enabled: r.isEnabled,
      subject: r.subject,
      body: r.body,
      tenant: r.organization?.tenant?.name || r.organization?.name || "Organization",
      organization_id: r.organizationId,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
      created_by: r.createdBy
        ? {
            id: r.createdBy.id,
            full_name: r.createdBy.fullName,
            email: r.createdBy.email,
          }
        : null,
    }));

    // 10. Return final shape
    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.log(`Error in listOrgEmailTemplatesRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Get a single template by ID for the organization.
 */
export const getOrgEmailTemplateByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = await getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const template = await prisma.organizationEmailTemplate.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            tenant: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!template) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Email template not found.",
      };
    }

    return {
      id: template.id,
      type: template.type,
      name: template.name,
      status: template.isEnabled,
      is_enabled: template.isEnabled,
      subject: template.subject,
      body: template.body,
      tenant: template.organization?.tenant?.name || template.organization?.name || "Organization",
      organization_id: template.organizationId,
      created_at: template.createdAt,
      updated_at: template.updatedAt,
      created_by: template.createdBy
        ? {
            id: template.createdBy.id,
            full_name: template.createdBy.fullName,
            email: template.createdBy.email,
          }
        : null,
    };
  } catch (error) {
    console.log(`Error in getOrgEmailTemplateByIdRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Internal query: Get email template by notification type for an organization.
 * Used during email dispatching.
 *
 * @param {string} organizationId
 * @param {string} type - NotificationType
 * @returns {Promise<Object|null>}
 */
export const getOrgEmailTemplateByTypeRepo = async (organizationId, type) => {
  try {
    if (!organizationId || !type) return null;

    const template = await prisma.organizationEmailTemplate.findFirst({
      where: {
        organizationId,
        type,
        deletedAt: null,
      },
    });

    return template;
  } catch (error) {
    console.log(`Error in getOrgEmailTemplateByTypeRepo: ${error.message}`);
    return null;
  }
};

/**
 * Create a new email template for the organization.
 */
export const createOrgEmailTemplateRepo = async (context) => {
  const { req } = context;
  const { type, name, subject, body, isEnabled } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const createdById = getUserId(req.headers);
  const validCreatedById = await resolveValidUserId(createdById);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    // Check if active template for this type already exists
    const existing = await prisma.organizationEmailTemplate.findFirst({
      where: {
        organizationId,
        type,
        deletedAt: null,
      },
    });

    if (existing) {
      throw {
        status: HTTP_CONFLICT,
        message: `A template for notification type '${type}' already exists. Use PUT to update it.`,
      };
    }

    const template = await prisma.organizationEmailTemplate.create({
      data: {
        organizationId,
        type,
        name,
        subject,
        body,
        isEnabled: isEnabled !== undefined ? isEnabled : true,
        createdById: validCreatedById,
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_CREATE,
      resourceType: "email-template",
      resourceId: template.id,
    });

    return template;
  } catch (error) {
    console.log(`Error in createOrgEmailTemplateRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Update an existing email template.
 */
export const updateOrgEmailTemplateRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { name, subject, body, isEnabled } = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    const existing = await prisma.organizationEmailTemplate.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Email template not found.",
      };
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (subject !== undefined) updateData.subject = subject;
    if (body !== undefined) updateData.body = body;
    if (isEnabled !== undefined) updateData.isEnabled = isEnabled;

    const updatedTemplate = await prisma.organizationEmailTemplate.update({
      where: { id: existing.id },
      data: updateData,
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_UPDATE,
      resourceType: "email-template",
      resourceId: updatedTemplate.id,
    });

    return updatedTemplate;
  } catch (error) {
    console.log(`Error in updateOrgEmailTemplateRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Toggle active status (isEnabled) of an email template.
 */
export const toggleOrgEmailTemplateRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { isEnabled } = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    const existing = await prisma.organizationEmailTemplate.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Email template not found.",
      };
    }

    const updatedTemplate = await prisma.organizationEmailTemplate.update({
      where: { id: existing.id },
      data: { isEnabled },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_TOGGLE,
      resourceType: "email-template",
      resourceId: updatedTemplate.id,
      metadata: { isEnabled, type: existing.type },
    });

    return updatedTemplate;
  } catch (error) {
    console.log(`Error in toggleOrgEmailTemplateRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Delete (soft-delete) an email template.
 */
export const deleteOrgEmailTemplateRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    const existing = await prisma.organizationEmailTemplate.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Email template not found.",
      };
    }

    await prisma.organizationEmailTemplate.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_DELETE,
      resourceType: "email-template",
      resourceId: existing.id,
    });

    return;
  } catch (error) {
    console.log(`Error in deleteOrgEmailTemplateRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Reset all organization email templates back to system defaults.
 */
export const resetOrgEmailTemplatesToDefaultsRepo = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);
  const createdById = getUserId(req.headers);
  const validCreatedById = await resolveValidUserId(createdById);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found.",
      };
    }

    // Soft-delete all existing active templates
    await prisma.organizationEmailTemplate.updateMany({
      where: { organizationId, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    // Re-create all default templates
    const createdTemplates = [];
    for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
      const created = await prisma.organizationEmailTemplate.create({
        data: {
          organizationId,
          type: tpl.type,
          name: tpl.name,
          subject: tpl.subject,
          body: tpl.body,
          isEnabled: true,
          createdById: validCreatedById,
        },
      });
      createdTemplates.push(created);
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_RESET_DEFAULTS,
      resourceType: "email-template",
      resourceId: organizationId,
    });

    return createdTemplates;
  } catch (error) {
    console.log(`Error in resetOrgEmailTemplatesToDefaultsRepo: ${error.message}`);
    throw error;
  }
};
