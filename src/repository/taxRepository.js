import prisma from "../config/prismaClient.js";
import { getUserId } from "../utils/helper.js";
import { HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_NOT_FOUND, AUDIT_ACTIONS } from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";


/**
 * Create a tax
 */
export const createTax = async (context) => {
  const { req } = context;
  let { rate, type } = req.body;
  const userId = await getUserId(req.headers);
  try {
    type = type.trim().replace(/\s+/g, " ").toUpperCase();

    if (typeof rate === "string") {
      rate = rate.replace("%", "").trim();
    }
    rate = parseFloat(rate);

    if (isNaN(rate)) {
      throw { status: HTTP_BAD_REQUEST, message: "Invalid tax rate." };
    }

    const existingTax = await prisma.tax.findFirst({
      where: {
        type,
        rate,
      },
    });

    if (existingTax) {
      throw {
        status: HTTP_CONFLICT,
        message: `Tax with type '${type}' and rate '${rate}%' already exists.`,
      };
    }
    const tax = await prisma.tax.create({
      data: {
        type,
        rate,
        ...(userId && {
          createdBy: {
            connect: { id: userId },
          },
        }),
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      userId,
      action: AUDIT_ACTIONS.TAX_CREATE,
      resourceType: "tax",
      resourceId: String(tax.id),
      metadata: { type: tax.type, rate: tax.rate },
    });

    return {
      id: tax.id,
      type: tax.type,
      rate: tax.rate,
      created_at: tax.createdAt,
      updated_at: tax.updatedAt ?? null,
      created_by: tax.createdBy?.fullName || null,
    };
  } catch (e) {
    console.error(`Error creating tax: ${e.message}`);
    throw e;
  }
};

/**
 * To get a taxes
 */
export const getTaxes = async (context) => {
  const { req } = context;
  try {
    let { page, size, sort } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      type: "type",
      rate: "rate",
      created_at: "createdAt",
      updated_at: "updatedAt",
      created_by: "createdBy"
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

    const totalTaxes = await prisma.tax.count();

    const taxes = await prisma.tax.findMany({
      orderBy,
      skip,
      take: size,
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        }
      }
    });

    const lastPage = Math.ceil(totalTaxes / size) || 1;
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
      type: "TYPE",
      rate: "RATE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      created_by: "CREATED BY"
    };

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TAX_VIEW,
      resourceType: "tax",
      metadata: { page, size, total: totalTaxes },
    });

    if (!taxes || taxes.count === 0) {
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

    const transformedTaxes = taxes.map((tax) => ({
      id: tax?.id,
      type: tax?.type,
      rate: tax?.rate,
      created_at: tax?.createdAt,
      updated_at: tax?.updatedAt ?? null,
      created_by: tax.createdBy?.fullName || "-"
    }));

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalTaxes,
        last_page: lastPage,
        next_page_url: nextPageUrl,
        prev_page_url: prevPageUrl,
      },
      items: transformedTaxes,
      columns,
    };
  } catch (e) {
    console.log(`Error getting taxes: ${e.message}`);
    throw e;
  }
};

/**
 * To get tax
 */
export const getTax = async (context) => {
  const { req } = context;
  const id = req.params.id;

  if (!id) {
    throw { status: HTTP_NOT_FOUND, message: "Invalid tax id." };
  }

  try {
    const tax = await prisma.tax.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        },
      }
    });

    if (!tax) {
      throw { status: HTTP_NOT_FOUND, message: `Tax not found.` };
    }

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TAX_VIEW,
      resourceType: "tax",
      resourceId: String(tax.id),
      metadata: { type: tax.type, rate: tax.rate },
    });

    const formattedResponse = {
      id: tax.id,
      type: tax.type,
      rate: tax.rate,
      created_at: tax.createdAt,
      updated_at: tax.updatedAt ?? null,
      created_by: tax.createdBy?.fullName || "-"
    };

    return formattedResponse;
  } catch (e) {
    console.error(`Error getting Tax: ${e.message}`);
    throw e;
  }
};

/**
 * To update a tax
 */
export const updateTax = async (context) => {
  const { req } = context;
  const id = req.params.id;
  let { rate, type } = req.body;

  if (!id) {
    throw { status: HTTP_BAD_REQUEST, message: "Invalid tax id." };
  }

  try {
    const existingTax = await prisma.tax.findUnique({ where: { id } });

    if (!existingTax) {
      throw {
        status: HTTP_NOT_FOUND,
        message: `Tax not found.`,
      };
    }

    type = type.trim().replace(/\s+/g, " ").toUpperCase();

    if (typeof rate === "string") {
      rate = rate.replace("%", "").trim();
    }
    rate = parseFloat(rate);

    if (isNaN(rate)) {
      throw { status: HTTP_BAD_REQUEST, message: "Invalid tax rate." };
    }

    const existingTaxByTypeAndRate = await prisma.tax.findFirst({
      where: {
        type,
        rate,
      },
    });

    if (
      existingTaxByTypeAndRate &&
      existingTax.id !== existingTaxByTypeAndRate.id
    ) {
      throw {
        status: HTTP_CONFLICT,
        message: `Tax with type '${type}' and rate '${rate}%' already exists with different taxId.`,
      };
    }

    const tax = await prisma.tax.update({
      where: { id },
      data: {
        type,
        rate,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        },
      }
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TAX_UPDATE,
      resourceType: "tax",
      resourceId: String(tax.id),
      metadata: { type: tax.type, rate: tax.rate },
    });

    const formattedResponse = {
      id: tax.id,
      type: tax.type,
      rate: tax.rate,
      created_at: tax.createdAt,
      updated_at: tax.updatedAt ?? null,
      created_by: tax.createdBy?.fullName || "-"
    };

    return formattedResponse;
  } catch (e) {
    console.error(`Error updating Tax: ${e.message}`);
    throw e;
  }
};

/**
 * To delete tax
 */
export const deleteTax = async (context) => {
  const { req } = context;
  const id = req.params.id;

  if (!id) {
    throw { status: HTTP_NOT_FOUND, message: "Invalid tax id." };
  }

  try {
    const existing = await prisma.tax.findUnique({ where: { id } });
    if (!existing) {
      throw { status: HTTP_NOT_FOUND, message: `Tax not found.` };
    }

    const tax = await prisma.tax.delete({
      where: { id },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true
          }
        }
      }
    });

    await createAuditLog(context, {
      action: AUDIT_ACTIONS.TAX_DELETE,
      resourceType: "tax",
      resourceId: String(tax.id),
      metadata: { type: tax.type, rate: tax.rate },
    });

    const formattedResponse = {
      id: tax.id,
      type: tax.type,
      rate: tax.rate,
      created_at: tax.createdAt,
      updated_at: tax.updatedAt ?? null,
      created_by: tax.createdBy?.fullName || "-"
    };

    return formattedResponse;
  } catch (e) {
    console.error(`Error deleting Tax: ${e.message}`);
    throw e;
  }
};
