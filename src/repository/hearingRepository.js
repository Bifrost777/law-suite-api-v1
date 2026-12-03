import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId } from "../utils/helper.js";
import { formatCaseHearing } from "./caseRepository.js";
import { createAuditLog } from "../services/auditLogService.js";


export const getGlobalHearingsRepo = async (context) => {
  const { req } = context;
  let {
    page,
    size,
    sort,
    status,
    hearing_type,
    date_from,
    date_to,
    case_id,
    search,
  } = req.query || {};

  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Organization context is required.",
      };
    }

    const sortFieldMap = {
      id: "id",
      hearing_date: "hearingDate",
      hearing_number: "hearingNumber",
      status: "status",
      hearing_type: "hearingType",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { hearingDate: "asc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) orderBy = { [prismaField]: order };
    }

    const where = {
      organizationId,
      deletedAt: null,
    };

    if (case_id) where.caseId = case_id;
    if (status) where.status = status;
    if (hearing_type) where.hearingType = hearing_type;

    if (date_from || date_to) {
      where.hearingDate = {};
      if (date_from) where.hearingDate.gte = new Date(date_from);
      if (date_to) where.hearingDate.lte = new Date(date_to);
    }

    if (search?.trim()) {
      where.OR = [
        { courtName: { contains: search.trim(), mode: "insensitive" } },
        { judgeName: { contains: search.trim(), mode: "insensitive" } },
        { benchName: { contains: search.trim(), mode: "insensitive" } },
        { purpose: { contains: search.trim(), mode: "insensitive" } },
        { agenda: { contains: search.trim(), mode: "insensitive" } },
        { notes: { contains: search.trim(), mode: "insensitive" } },
        { case: { title: { contains: search.trim(), mode: "insensitive" } } },
        {
          case: {
            caseNumber: { contains: search.trim(), mode: "insensitive" },
          },
        },
      ];
    }

    const [hearings, total] = await Promise.all([
      prisma.caseHearing.findMany({
        where,
        orderBy,
        skip,
        take: size,
        include: {
          case: { select: { id: true, caseNumber: true, title: true } },
          createdBy: { select: { id: true, fullName: true } },
          updatedBy: { select: { id: true, fullName: true } },
        },
      }),
      prisma.caseHearing.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      if (sort) params.set("sort", sort);
      if (case_id) params.set("case_id", case_id);
      if (status) params.set("status", status);
      if (hearing_type) params.set("hearing_type", hearing_type);
      if (date_from) params.set("date_from", date_from);
      if (date_to) params.set("date_to", date_to);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      organization_id: "ORGANIZATION ID",
      case_id: "CASE ID",
      case_number: "CASE NUMBER",
      case_title: "CASE TITLE",
      hearing_number: "HEARING NUMBER",
      hearing_date: "HEARING DATE",
      hearing_time: "HEARING TIME",
      status: "STATUS",
      hearing_type: "HEARING TYPE",
      court_name: "COURT NAME",
      court_number: "COURT NUMBER",
      court_room: "COURT ROOM",
      judge_name: "JUDGE NAME",
      bench_name: "BENCH NAME",
      purpose: "PURPOSE",
      agenda: "AGENDA",
      description: "DESCRIPTION",
      outcome: "OUTCOME",
      order_details: "ORDER DETAILS",
      adjournment_reason: "ADJOURNMENT REASON",
      next_hearing_date: "NEXT HEARING DATE",
      reminder_at: "REMINDER AT",
      reminder_sent: "REMINDER SENT",
      notes: "NOTES",
      created_by_id: "CREATED BY ID",
      created_by_name: "CREATED BY NAME",
      updated_by_id: "UPDATED BY ID",
      updated_by_name: "UPDATED BY NAME",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_VIEW,
      resourceType: "hearing",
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
      items: hearings.map(formatCaseHearing),
      columns,
    };
  } catch (error) {
    console.error("Error getting global hearings:", error);
    throw error;
  }
};

export const getGlobalHearingByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params;

  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Organization context is required.",
      };
    }

    const hearing = await prisma.caseHearing.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        case: { select: { id: true, caseNumber: true, title: true } },
        createdBy: { select: { id: true, fullName: true } },
        updatedBy: { select: { id: true, fullName: true } },
      },
    });

    if (!hearing) {
      throw { status: HTTP_NOT_FOUND, message: "Hearing not found." };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_VIEW,
      resourceType: "hearing",
      resourceId: hearing.id,
      metadata: { caseId: hearing.caseId, hearingNumber: hearing.hearingNumber },
    });

    return formatCaseHearing(hearing);
  } catch (error) {
    console.error("Error getting global hearing:", error);
    throw error;
  }
};
