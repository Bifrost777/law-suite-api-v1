import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";
import { generateFolderPath } from "../utils/documentHelper.js";
import { storageService } from "../services/storageService.js";
import { getStorageConfigByOrgId } from "./storageRepository.js";
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
} from "../config/uploadConfig.js";
import fs from "fs";
import path from "path";
import { getOrganizationStorageConfig } from "../services/storageConfigService.js";
import { uploadFile, UPLOAD_BASE_DIRS } from "../utils/uploadHelper.js";
import {
  createCaseFieldHistories,
  createCaseHistory,
} from "../utils/caseHistoryHelper.js";
import { getExpiresInDays, parseBoolean } from "../utils/dateUtils.js";
import { CaseCategory, MilestoneStatus } from "@prisma/client";
import { getSecureDocumentUrl } from "../utils/documentUrlHelper.js";
import { sendCaseStatusUpdateMail } from "../services/otpService.js";
import { createAndSendNotification, createAndSendBulkNotifications } from "../services/notificationService.js";


export const generateCaseNumber = async (organizationId) => {
  const year = new Date().getFullYear();

  const latestCase = await prisma.case.findFirst({
    where: {
      organizationId,
      caseNumber: {
        startsWith: `CASE-${year}-`,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      caseNumber: true,
    },
  });

  let nextNumber = 1;

  if (latestCase?.caseNumber) {
    const lastSequence = parseInt(latestCase.caseNumber.split("-")[2], 10);
    nextNumber = lastSequence + 1;
  }
  return `CASE-${year}-${String(nextNumber).padStart(6, "0")}`;
};

// create a case
export const createCase = async (context) => {
  try {
    const { req } = context;
    const {
      title,
      description,
      case_type,
      case_category,
      priority,
      status,
      court_name,
      court_number,
      court_room,
      bench_name,
      judge_name,
      filing_date,
      next_hearing_date,
      remarks,
      case_value,
      opposite_party_name,
      opposite_party_advocate,
      client_id,
      assigned_to,
      member_ids = [],
    } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    if (client_id) {
      const client = await prisma.user.findFirst({
        where: {
          id: client_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!client) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid client selected.",
        };
      }
    }

    if (assigned_to) {
      const assignedUser = await prisma.user.findFirst({
        where: {
          id: assigned_to,
          organizationId,
          deletedAt: null,
        },
      });

      if (!assignedUser) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid assigned user selected.",
        };
      }
    }

    const finalCaseNumber = await generateCaseNumber(organizationId);

    const createdCase = await prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.create({
        data: {
          title,
          caseNumber: finalCaseNumber,
          description: description || null,
          caseType: case_type,
          caseCategory: case_category || null,
          priority: priority || "medium",
          status: status || "scheduled",
          courtName: court_name || null,
          courtNumber: court_number || "1",
          judgeName: judge_name || null,
          filingDate: filing_date ? new Date(filing_date) : new Date(),
          nextHearingDate: next_hearing_date
            ? new Date(next_hearing_date)
            : null,
          remarks: remarks || null,
          caseValue:
            case_value !== undefined && case_value !== null && case_value !== ""
              ? Math.round(Number(case_value) * 100) / 100
              : null,
          oppositePartyName: opposite_party_name || null,
          oppositePartyAdvocate: opposite_party_advocate || null,
          organizationId,
          clientId: client_id || null,
          assignedTo: assigned_to || null,
          createdById: userId,
          archivedAt: null,
          closedById: null,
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

      await createCaseHistory(tx, {
        caseId: caseRecord.id,
        action: "case-created",
        changedById: userId,
        fieldName: "Case",
        oldValue: null,
        newValue: {
          title: caseRecord.title,
          status: caseRecord.status,
          caseNumber: caseRecord.caseNumber,
        },
        remarks: "Case created",
      });

      if (next_hearing_date) {
        await tx.caseHearing.create({
          data: {
            organizationId,
            caseId: caseRecord.id,
            hearingDate: new Date(next_hearing_date),
            courtName: court_name || null,
            courtNumber: court_number || "1",
            hearingNumber: 1,
            agenda: description,
            courtRoom: court_room || "1",
            benchName: bench_name || null,
            judgeName: judge_name || null,
            status: "scheduled",
            hearingType: "general",
            purpose: "Initial Hearing",
            createdById: userId,
          },
        });
        await syncCaseNextHearingDate(tx, caseRecord.id);
      }

      let finalMemberIds = Array.isArray(member_ids)
        ? member_ids.map((id) => id?.trim())
        : [];

      const assigned = assigned_to?.trim();

      if (assigned) {
        finalMemberIds = finalMemberIds.filter((id) => id !== assigned);
      }

      const uniqueMembers = [
        ...new Set([...(assigned ? [assigned] : []), ...finalMemberIds]),
      ]
        .map((id) => id?.trim())
        .filter(Boolean);
      if (uniqueMembers.length > 0) {
        // Validate users
        const validUsers = await tx.user.findMany({
          where: {
            id: { in: uniqueMembers },
            organizationId,
            deletedAt: null,
          },
        });

        const validIds = validUsers.map((user) => user.id);

        const invalid = uniqueMembers.filter((id) => !validIds.includes(id));

        if (invalid.length > 0) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: `Invalid users: ${invalid.join(", ")}`,
          };
        }

        const roleUsers = await tx.roleUser.findMany({
          where: {
            userId: {
              in: validIds,
            },
            role: {
              organizationId,
            },
          },
          select: {
            userId: true,
            roleId: true,
          },
        });

        const roleMap = new Map(
          roleUsers.map((item) => [item.userId, item.roleId]),
        );
        await tx.caseMember.createMany({
          data: validIds.map((id) => ({
            caseId: caseRecord.id,
            userId: id,
            roleId: roleMap.get(id) ?? null,
            assignedById: userId,
          })),
          skipDuplicates: true,
        });
      }

      await createCaseHistory(tx, {
        caseId: caseRecord.id,
        action: "case-created",
        changedById: userId,
        fieldName: "Case",
        oldValue: null,
        newValue: {
          title: caseRecord.title,
          caseNumber: caseRecord.caseNumber,
          status: caseRecord.status,
        },
        remarks: "Case created",
      });

      return caseRecord;
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_CREATE,
      resourceType: "case",
      resourceId: createdCase.id,
      metadata: {
        title: createdCase.title,
        caseNumber: createdCase.caseNumber,
        caseType: createdCase.caseType,
      },
    });

    const caseRecipients = [
      ...(assigned_to ? [assigned_to] : []),
      ...(Array.isArray(member_ids) ? member_ids : []),
    ].map((id) => id?.trim()).filter(Boolean);

    if (caseRecipients.length > 0) {
      createAndSendBulkNotifications({
        organizationId,
        recipientIds: caseRecipients,
        senderId: userId,
        title: "New Case Assigned",
        message: `You have been assigned to case "${createdCase.title || createdCase.caseNumber}"`,
        type: "case_assigned",
        entityType: "case",
        entityId: createdCase.id,
        metadata: { caseId: createdCase.id, caseNumber: createdCase.caseNumber },
      });
    }

    const formattedResponse = {
      id: createdCase.id,
      title: createdCase.title,
      case_number: createdCase.caseNumber,
      description: createdCase.description,
      case_type: createdCase.caseType,
      case_category: createdCase.caseCategory,
      priority: createdCase.priority,
      status: createdCase.status,
      court_name: createdCase.courtName,
      court_number: createdCase.courtNumber,
      judge_name: createdCase.judgeName,
      filing_date: createdCase.filingDate,
      next_hearing_date: createdCase.nextHearingDate,
      closed_date: createdCase.closedDate,
      remarks: createdCase.remarks,
      case_value: createdCase.caseValue,
      opposite_party_name: createdCase.oppositePartyName,
      opposite_party_advocate: createdCase.oppositePartyAdvocate,
      organization_id: createdCase.organizationId,
      client_id: createdCase.clientId,
      assigned_to: createdCase.assignedTo,
      created_by: createdCase.createdBy?.fullName || "-",
      archived_at: createdCase.archivedAt,
      closed_by_id: createdCase.closedById,
      created_at: createdCase.createdAt,
      updated_at: createdCase.updatedAt,
      deleted_at: createdCase.deletedAt,
    };
    return formattedResponse;
  } catch (error) {
    console.error("Error creating case:", error);
    throw error;
  }
};

// To get a cases
export const getCases = async (context) => {
  const { req, res } = context;
  try {
    let {
      page,
      size,
      sort,
      status,
      caseType,
      caseCategory,
      priority,
      assignedTo,
      clientId,
      search,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      case_number: "caseNumber",
      title: "title",
      description: "description",
      case_type: "caseType",
      case_category: "caseCategory",
      priority: "priority",
      status: "status",
      court_name: "courtName",
      court_number: "courtNumber",
      judge_name: "judgeName",
      filing_date: "filingDate",
      next_hearing_date: "nextHearingDate",
      closed_date: "closedDate",
      case_value: "caseValue",
      opposite_party_name: "oppositePartyName",
      opposite_party_advocate: "oppositePartyAdvocate",
      remarks: "remarks",
      client: "clientId",
      assigned_to: "assignedTo",
      assigned_to_user: "assignedTo",
      created_by: "createdById",
      closed_by: "closedById",
      archived_at: "archivedAt",
      created_at: "createdAt",
      updated_at: "updatedAt",
      deleted_at: "deletedAt",
    };

    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = await getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }
    const caseCategories = Object.values(CaseCategory);
    if (caseCategory && !caseCategories.includes(caseCategory)) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: `Invalid case category: ${caseCategory}`,
      };
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: currentUserId },
      include: {
        roleUsers: {
          where: { deletedAt: null },
          include: { role: true },
        },
      },
    });

    if (!currentUser) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "User not found.",
      };
    }

    if (currentUser.isGlobal) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super admin is not allowed to access cases.",
      };
    }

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

    const conditions = [];

    if (currentUser.isClient) {
      conditions.push({ clientId: currentUserId });
    } else {
      const roleSlugs =
        currentUser.roleUsers?.map((ru) => ru.role?.slug).filter(Boolean) || [];

      if (roleSlugs.length === 0) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "Access denied: User has no role assigned",
        };
      }

      const isAdmin = roleSlugs.includes("admin");

      if (!isAdmin) {
        conditions.push({
          OR: [
            { assignedTo: currentUserId },
            { members: { some: { userId: currentUserId } } },
          ],
        });
      }
    }

    if (status) conditions.push({ status });
    if (caseType) conditions.push({ caseType });
    if (caseCategory) conditions.push({ caseCategory });
    if (priority) conditions.push({ priority });
    if (assignedTo) conditions.push({ assignedTo });
    if (clientId && !currentUser.isClient) conditions.push({ clientId });

    if (search) {
      conditions.push({
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          { caseNumber: { contains: search, mode: "insensitive" } },
        ],
      });
    }

    const where = {
      organizationId,
      deletedAt: null,
      ...(conditions.length > 0 ? { AND: conditions } : {}),
    };
    const totalCases = await prisma.case.count({
      where,
    });
    const cases = await prisma.case.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignedToUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        closedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    const lastPage = Math.ceil(totalCases / size);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (status) params.set("status", status);
      if (caseType) params.set("caseType", caseType);
      if (caseCategory) params.set("caseCategory", caseCategory);
      if (priority) params.set("priority", priority);
      if (search?.trim()) params.set("search", search.trim());

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      case_number: "CASE NUMBER",
      title: "TITLE",
      description: "DESCRIPTION",
      case_type: "CASE TYPE",
      case_category: "CASE CATEGORY",
      priority: "PRIORITY",
      status: "STATUS",
      court_name: "COURT NAME",
      court_number: "COURT NUMBER",
      judge_name: "JUDGE NAME",
      filing_date: "FILING DATE",
      next_hearing_date: "NEXT HEARING DATE",
      closed_date: "CLOSED DATE",
      case_value: "CASE VALUE",
      opposite_party_name: "OPPOSITE PARTY",
      opposite_party_advocate: "OPPOSITE PARTY ADVOCATE",
      remarks: "REMARKS",
      client_id: "CLIENT",
      assigned_to: "ASSIGNED TO",
      assigned_to_user: "ASSIGNED USER",
      created_by: "CREATED BY",
      closed_by: "CLOSED BY",
      archived_at: "ARCHIVED AT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      deleted_at: "DELETED AT",
    };

    if (!cases || cases.length === 0) {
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
    const transformedCases = cases.map((caseData) => ({
      id: caseData.id,
      title: caseData.title,
      case_number: caseData.caseNumber,
      description: caseData.description,
      case_type: caseData.caseType,
      case_category: caseData.caseCategory,
      priority: caseData.priority,
      status: caseData.status,
      court_name: caseData.courtName,
      court_number: caseData.courtNumber,
      judge_name: caseData.judgeName,
      filing_date: caseData.filingDate,
      next_hearing_date: caseData.nextHearingDate,
      closed_date: caseData.closedDate,
      remarks: caseData.remarks,
      case_value: caseData.caseValue,
      opposite_party_name: caseData.oppositePartyName,
      opposite_party_advocate: caseData.oppositePartyAdvocate,
      organization_id: caseData.organizationId,
      client_id: caseData.clientId,
      client_name: caseData.client?.fullName || null,
      assigned_to: caseData.assignedTo,
      assigned_to_name: caseData.assignedToUser?.fullName || null,
      created_by_id: caseData.createdById,
      created_by: caseData.createdBy?.fullName || null,
      closed_by_id: caseData.closedById || null,
      closed_by_name: caseData.closedBy?.fullName || null,
      archived_at: caseData.archivedAt,
      created_at: caseData.createdAt,
      updated_at: caseData.updatedAt,
      deleted_at: caseData.deletedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case",
      metadata: { page, size, total: totalCases },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalCases,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: transformedCases,
      columns,
    };
  } catch (error) {
    console.error("Error getting cases:", error);
    throw error;
  }
};

// To get a specific case
export const getCase = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;

    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = await getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: currentUserId },
      include: {
        roleUsers: {
          where: { deletedAt: null },
          include: { role: true },
        },
      },
    });

    if (!currentUser) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "User not found.",
      };
    }

    if (currentUser.isGlobal) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super admin is not allowed to access cases.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        assignedToUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        closedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
          },
        },
        documents: {
          orderBy: {
            createdAt: "desc",
          },
        },
        hearings: {
          orderBy: {
            hearingDate: "desc",
          },
        },
        notes: true,
        histories: {
          orderBy: {
            createdAt: "desc",
          },
        },
        tasks: true,
        timeEntries: true,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    if (currentUser.isClient) {
      if (caseData.clientId !== currentUserId) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "You do not have access to this case",
        };
      }
    } else {
      const roleSlugs =
        currentUser.roleUsers?.map((ru) => ru.role?.slug).filter(Boolean) || [];

      if (roleSlugs.length === 0) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "Access denied: User has no role assigned",
        };
      }

      const isAdmin = roleSlugs.includes("admin");

      if (!isAdmin) {
        const isAssigned = caseData.assignedTo === currentUserId;
        const isMember = caseData.members?.some(
          (m) => m.userId === currentUserId
        );

        if (!isAssigned && !isMember) {
          throw {
            status: HTTP_FORBIDDEN,
            message: "You do not have access to this case",
          };
        }
      }
    }
    const formattedResponse = {
      id: caseData.id,
      title: caseData.title,
      case_number: caseData.caseNumber,
      description: caseData.description,
      case_type: caseData.caseType,
      case_category: caseData.caseCategory,
      priority: caseData.priority,
      status: caseData.status,
      court_name: caseData.courtName,
      court_number: caseData.courtNumber,
      judge_name: caseData.judgeName,
      filing_date: caseData.filingDate,
      next_hearing_date: caseData.nextHearingDate,
      closed_date: caseData.closedDate,
      remarks: caseData.remarks,
      case_value: caseData.caseValue,
      opposite_party_name: caseData.oppositePartyName,
      opposite_party_advocate: caseData.oppositePartyAdvocate,
      organization_id: caseData.organizationId,
      client_id: caseData.clientId,
      client_name: caseData.client?.fullName || null,
      assigned_to: caseData.assignedTo,
      assigned_to_name: caseData.assignedToUser?.fullName || null,
      created_by_id: caseData.createdById,
      created_by: caseData.createdBy?.fullName || null,
      closed_by_id: caseData.closedById || null,
      closed_by_name: caseData.closedBy?.fullName || null,
      archived_at: caseData.archivedAt,
      created_at: caseData.createdAt,
      updated_at: caseData.updatedAt,
      deleted_at: caseData.deletedAt,
      members: caseData.members,
      documents: caseData.documents,
      hearings: caseData.hearings,
    };
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case",
      resourceId: caseData.id,
      metadata: { title: caseData.title, caseNumber: caseData.caseNumber },
    });

    return formattedResponse;
  } catch (e) {
    console.log(`Error getting case: ${e.message}`);
    throw e;
  }
};

// To update a case
export const updateCase = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;
    const caseId = req.params.id;

    const {
      title,
      description,
      case_type,
      case_category,
      priority,
      status,
      court_name,
      court_number,
      court_room,
      bench_name,
      judge_name,
      filing_date,
      next_hearing_date,
      remarks,
      case_value,
      opposite_party_name,
      opposite_party_advocate,
      client_id,
      assigned_to,
      member_ids = [],
    } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingCase = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      include: {
        client: {
          select: {
            id: true,
            email: true,
            fullName: true,
            firstName: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        members: {
          select: {
            userId: true,
          },
        },
      },
    });


    if (!existingCase) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Case not found",
      };
    }
    if (client_id) {
      const client = await prisma.user.findFirst({
        where: {
          id: client_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!client) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid client selected.",
        };
      }
    }

    if (assigned_to) {
      const assignedUser = await prisma.user.findFirst({
        where: {
          id: assigned_to,
          organizationId,
          deletedAt: null,
        },
      });

      if (!assignedUser) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid assigned user selected.",
        };
      }
    }

    const updatedCase = await prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.update({
        where: { id: caseId },
        data: {
          title,
          description: description || null,
          caseType: case_type,
          caseCategory: case_category || null,
          priority: priority || "medium",
          status: status ?? existingCase.status,
          courtName: court_name || null,
          courtNumber: court_number || null,
          judgeName: judge_name || null,
          filingDate:
            filing_date !== undefined
              ? filing_date
                ? new Date(filing_date)
                : null
              : existingCase.filingDate,
          nextHearingDate:
            next_hearing_date !== undefined
              ? next_hearing_date
                ? new Date(next_hearing_date)
                : null
              : existingCase.nextHearingDate,
          remarks: remarks || null,
          caseValue:
            case_value !== undefined && case_value !== null && case_value !== ""
              ? Math.round(Number(case_value) * 100) / 100
              : existingCase.caseValue,
          oppositePartyName: opposite_party_name || null,
          oppositePartyAdvocate: opposite_party_advocate || null,
          clientId: client_id || null,
          assignedTo: assigned_to || null,
          archivedAt:
            status === "archived"
              ? new Date()
              : status && status !== "archived"
                ? null
                : undefined,
          closedDate:
            status === "closed"
              ? new Date()
              : status && status !== "closed"
                ? null
                : undefined,
          closedById:
            status === "closed"
              ? userId
              : status && status !== "closed"
                ? null
                : undefined,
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
      // Sync case hearing
      if (next_hearing_date !== undefined) {
        if (next_hearing_date) {
          const hearingDate = new Date(next_hearing_date);

          // Check if there is already a scheduled hearing
          const existingHearing = await tx.caseHearing.findFirst({
            where: {
              caseId,
              organizationId,
              status: "scheduled",
            },
            orderBy: {
              hearingDate: "asc",
            },
          });

          if (existingHearing) {
            await tx.caseHearing.update({
              where: {
                id: existingHearing.id,
              },
              data: {
                hearingDate,
                courtName: court_name ?? existingHearing.courtName,
                courtNumber: court_number ?? existingHearing.courtNumber,
                courtRoom: court_room ?? existingHearing.courtRoom,
                benchName: bench_name ?? existingHearing.benchName,
                judgeName: judge_name ?? existingHearing.judgeName,
              },
            });
          } else {
            await tx.caseHearing.create({
              data: {
                organizationId,
                caseId,
                hearingDate,
                courtName: court_name || null,
                courtNumber: court_number || null,
                courtRoom: court_room || null,
                benchName: bench_name || null,
                judgeName: judge_name || null,
                status: "scheduled",
                hearingType: "general",
                purpose: "Case Hearing",
                createdById: userId,
              },
            });
          }
        } else {
          // next_hearing_date was explicitly cleared
          await tx.caseHearing.updateMany({
            where: {
              caseId,
              organizationId,
              status: "scheduled",
            },
            data: {
              status: "cancelled",
            },
          });
        }

        // Keep Case.nextHearingDate synchronized with CaseHearing
        await syncCaseNextHearingDate(tx, caseId);
      }
      //  remove old members
      await tx.caseMember.deleteMany({
        where: { caseId },
      });

      const newCaseData = {
        title,
        description: description || null,
        caseType: case_type,
        caseCategory: case_category || null,
        priority: priority || "medium",
        status: status ?? existingCase.status,
        courtName: court_name || null,
        courtNumber: court_number || null,
        judgeName: judge_name || null,
        filingDate:
          filing_date !== undefined
            ? filing_date
              ? new Date(filing_date)
              : null
            : existingCase.filingDate,
        nextHearingDate:
          next_hearing_date !== undefined
            ? next_hearing_date
              ? new Date(next_hearing_date)
              : null
            : existingCase.nextHearingDate,
        remarks: remarks || null,
        caseValue:
          case_value !== undefined && case_value !== null && case_value !== ""
            ? Math.round(Number(case_value) * 100) / 100
            : existingCase.caseValue,
        oppositePartyName: opposite_party_name || null,
        oppositePartyAdvocate: opposite_party_advocate || null,
        clientId: client_id || null,
        assignedTo: assigned_to || null,
        member_ids: Array.isArray(member_ids)
          ? member_ids.map((id) => id?.trim()).filter(Boolean)
          : [],
      };

      if (newCaseData.member_ids.length === 0) {
        delete newCaseData.member_ids;
      }

      if (existingCase) {
        await createCaseFieldHistories(
          tx,
          caseId,
          userId,
          existingCase,
          newCaseData,
          "Case updated",
        );
      }

      // prepare member list
      let finalMemberIds = Array.isArray(member_ids)
        ? member_ids.map((id) => id?.trim())
        : [];

      const assigned = assigned_to?.trim();

      if (assigned) {
        finalMemberIds = finalMemberIds.filter((id) => id !== assigned);
      }

      const uniqueMembers = [
        ...new Set([...(assigned ? [assigned] : []), ...finalMemberIds]),
      ]
        .map((id) => id?.trim())
        .filter(Boolean);

      //  validate users
      if (uniqueMembers.length > 0) {
        const validUsers = await tx.user.findMany({
          where: {
            id: {
              in: uniqueMembers,
            },
            organizationId,
            deletedAt: null,
          },
        });

        const validIds = validUsers.map((user) => user.id);

        const invalid = uniqueMembers.filter((id) => !validIds.includes(id));

        if (invalid.length > 0) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: `Invalid users: ${invalid.join(", ")}`,
          };
        }

        const roleUsers = await tx.roleUser.findMany({
          where: {
            userId: {
              in: validIds,
            },
            role: {
              organizationId,
            },
          },
          select: {
            userId: true,
            roleId: true,
          },
        });

        const roleMap = new Map(
          roleUsers.map((item) => [item.userId, item.roleId]),
        );

        await tx.caseMember.createMany({
          data: validIds.map((id) => ({
            caseId,
            userId: id,
            roleId: roleMap.get(id) ?? null,
            assignedById: userId,
          })),
          skipDuplicates: true,
        });
      }
      return caseRecord;
    });

    const formattedResponse = {
      id: updatedCase.id,
      title: updatedCase.title,
      case_number: updatedCase.caseNumber,
      description: updatedCase.description,
      case_type: updatedCase.caseType,
      case_category: updatedCase.caseCategory,
      priority: updatedCase.priority,
      status: updatedCase.status,
      court_name: updatedCase.courtName,
      court_number: updatedCase.courtNumber,
      judge_name: updatedCase.judgeName,
      filing_date: updatedCase.filingDate,
      next_hearing_date: updatedCase.nextHearingDate,
      closed_date: updatedCase.closedDate,
      remarks: updatedCase.remarks,
      case_value: updatedCase.caseValue,
      opposite_party_name: updatedCase.oppositePartyName,
      opposite_party_advocate: updatedCase.oppositePartyAdvocate,
      organization_id: updatedCase.organizationId,
      client_id: updatedCase.clientId,
      assigned_to: updatedCase.assignedTo,
      created_by: updatedCase.createdBy?.fullName || "-",
      archived_at: updatedCase.archivedAt,
      closed_by_id: updatedCase.closedById,
      created_at: updatedCase.createdAt,
      updated_at: updatedCase.updatedAt,
      deleted_at: updatedCase.deletedAt,
    };
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_UPDATE,
      resourceType: "case",
      resourceId: updatedCase.id,
      metadata: {
        title: updatedCase.title,
        status: updatedCase.status,
      },
    });

    if (assigned_to !== undefined && assigned_to && assigned_to !== existingCase.assignedTo) {
      createAndSendNotification({
        organizationId,
        recipientId: assigned_to,
        senderId: userId,
        title: "Case Assigned to You",
        message: `You have been assigned to case "${updatedCase.title || updatedCase.caseNumber}"`,
        type: "case_assigned",
        entityType: "case",
        entityId: updatedCase.id,
        metadata: { caseId: updatedCase.id, caseNumber: updatedCase.caseNumber },
      });
    }

    // Send email notification to client if status changed and client email is available
    if (
      status !== undefined &&
      status !== existingCase.status &&
      existingCase.client?.email
    ) {
      const clientName =
        existingCase.client.fullName || existingCase.client.firstName || "Client";

      sendCaseStatusUpdateMail({
        to: existingCase.client.email,
        clientName,
        caseTitle: updatedCase.title || existingCase.title,
        caseNumber: updatedCase.caseNumber || existingCase.caseNumber,
        previousStatus: existingCase.status,
        newStatus: updatedCase.status,
        orgName: existingCase.organization?.name || "Law Suite",
        remarks: remarks || null,
        organizationId,
        recipientUserId: existingCase.client.id,
      });
    }

    if (status !== undefined && status !== existingCase.status) {
      prisma.caseMember.findMany({
        where: { caseId: updatedCase.id },
        select: { userId: true },
      }).then((members) => {
        const recipientIds = members.map((m) => m.userId);
        if (existingCase.client?.id) recipientIds.push(existingCase.client.id);

        createAndSendBulkNotifications({
          organizationId,
          recipientIds,
          senderId: userId,
          title: "Case Status Updated",
          message: `Case "${updatedCase.title || existingCase.caseNumber}" status changed to '${updatedCase.status}'`,
          type: "case_status_update",
          entityType: "case",
          entityId: updatedCase.id,
          metadata: { caseId: updatedCase.id, previousStatus: existingCase.status, newStatus: updatedCase.status },
        });
      }).catch(err => console.error("Error sending case status in-app notifications:", err));
    }

    return formattedResponse;

  } catch (error) {
    console.error("Error updating case:", error);
    throw error;
  }
};
export const updateCaseStatus = async (context) => {
  const { req } = context;
  try {
    const { id: caseId } = req.params;
    const { status } = req.body;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingCase = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      include: {
        client: {
          select: {
            id: true,
            email: true,
            fullName: true,
            firstName: true,
          },
        },
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!existingCase) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Case not found.",
      };
    }

    const updatedCase = await prisma.$transaction(async (tx) => {
      const caseRecord = await tx.case.update({
        where: {
          id: caseId,
        },
        data: {
          status,

          archivedAt:
            status === "archived"
              ? existingCase.archivedAt || new Date()
              : status !== "archived"
                ? null
                : undefined,

          closedDate:
            status === "closed"
              ? existingCase.closedDate || new Date()
              : status !== "closed"
                ? null
                : undefined,

          closedById:
            status === "closed"
              ? existingCase.closedById || userId
              : status !== "closed"
                ? null
                : undefined,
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

      await createCaseFieldHistories(
        tx,
        caseId,
        userId,
        existingCase,
        {
          status,
        },
        "Case status updated",
      );

      return caseRecord;
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_UPDATE,
      resourceType: "case",
      resourceId: updatedCase.id,
      metadata: {
        caseNumber: updatedCase.caseNumber,
        oldStatus: existingCase.status,
        newStatus: updatedCase.status,
      },
    });

    // Send email notification to client if status changed and client email is available
    if (existingCase.status !== status && existingCase.client?.email) {
      const remarks = req.body.remarks || req.body.description || null;
      const clientName =
        existingCase.client.fullName || existingCase.client.firstName || "Client";

      sendCaseStatusUpdateMail({
        to: existingCase.client.email,
        clientName,
        caseTitle: existingCase.title,
        caseNumber: existingCase.caseNumber,
        previousStatus: existingCase.status,
        newStatus: status,
        orgName: existingCase.organization?.name || "Law Suite",
        remarks,
        organizationId: existingCase.organizationId,
        recipientUserId: existingCase.client.id,
      });
    }

    return {
      id: updatedCase.id,
      title: updatedCase.title,
      case_number: updatedCase.caseNumber,
      status: updatedCase.status,
      archived_at: updatedCase.archivedAt,
      closed_date: updatedCase.closedDate,
      closed_by_id: updatedCase.closedById,
      updated_at: updatedCase.updatedAt,
    };

  } catch (error) {
    console.error("Error updating case status:", error);
    throw error;
  }
};

// To delete a case
export const deleteCase = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingCase = await prisma.case.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingCase) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.case.update({
        where: { id },
        data: {
          deletedAt: new Date(),
        },
      });

      await createAuditLog(context, {
        organizationId,
        action: AUDIT_ACTIONS.CASE_DELETE,
        resourceType: "case",
        resourceId: id,
        metadata: {
          title: existingCase.title,
          caseNumber: existingCase.caseNumber,
        },
      });
    });

    return "";
  } catch (error) {
    console.error("Error deleting case:", error);
    throw error;
  }
};
export const getCaseMembers = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;

  try {
    let { page, size, sort, search, role } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const sortFieldMap = {
      id: "id",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { createdAt: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      switch (field) {
        case "full_name":
          orderBy = {
            user: {
              fullName: order,
            },
          };
          break;

        case "email":
          orderBy = {
            user: {
              email: order,
            },
          };
          break;

        case "case_number":
          orderBy = {
            case: {
              caseNumber: order,
            },
          };
          break;

        case "role":
          orderBy = {
            role: {
              name: order,
            },
          };
          break;

        default: {
          const prismaField = sortFieldMap[field];

          if (!prismaField) {
            throw {
              status: HTTP_BAD_REQUEST,
              message: `Invalid sort field: ${field}`,
            };
          }

          orderBy = {
            [prismaField]: order,
          };
        }
      }
    }

    const where = {
      caseId,
      case: {
        is: {
          organizationId,
          deletedAt: null,
        },
      },
    };

    if (role) {
      where.role = {
        is: {
          slug: role,
        },
      };
    }

    if (search) {
      where.OR = [
        {
          user: {
            fullName: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
        {
          user: {
            email: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
        {
          case: {
            caseNumber: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
        {
          role: {
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      ];
    }

    const totalMembers = await prisma.caseMember.count({
      where,
    });

    const members = await prisma.caseMember.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        case: {
          select: {
            id: true,
            caseNumber: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(totalMembers / size);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search?.trim()) params.set("search", search.trim());
      if (role) params.set("role", role);

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      case_id: "CASE ID",
      case_number: "CASE NUMBER",
      user_id: "USER ID",
      full_name: "FULL NAME",
      email: "EMAIL",
      role_id: "ROLE ID",
      role: "ROLE",
      assigned_by_id: "ASSIGNED BY ID",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    if (!members.length) {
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

    const transformedMembers = members.map((member) => ({
      id: member.id,
      case_id: member.caseId,
      case_number: member.case?.caseNumber || null,
      user_id: member.user.id,
      full_name: member.user.fullName,
      email: member.user.email,
      role_id: member.role?.id || null,
      role: member.role?.name || null,
      assigned_by_id: member.assignedById || null,
      created_at: member.createdAt,
      updated_at: member.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case-member",
      resourceId: caseId,
      metadata: { page, size, total: totalMembers },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalMembers,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: transformedMembers,
      columns,
    };
  } catch (error) {
    console.error("Error getting case members:", error);
    throw error;
  }
};

export const formatCaseMember = (member) => ({
  id: member.id,
  case_id: member.caseId,
  case_number: member.case?.caseNumber || null,
  user_id: member.user?.id || member.userId,
  full_name: member.user?.fullName || null,
  email: member.user?.email || null,
  role_id: member.role?.id || member.roleId || null,
  role: member.role?.name || null,
  role_slug: member.role?.slug || null,
  assigned_by_id: member.assignedById || null,
  created_at: member.createdAt,
  updated_at: member.updatedAt,
});

export const addCaseMembers = async (context) => {
  const { req } = context;
  try {
    const { id: caseId } = req.params;
    const { user_id } = req.body;

    const assignedById = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingCase = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingCase) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    const user = await prisma.user.findFirst({
      where: {
        id: user_id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    });

    if (!user) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "User not found in this organization.",
      };
    }

    const existingMember = await prisma.caseMember.findUnique({
      where: {
        caseId_userId: {
          caseId,
          userId: user_id,
        },
      },
    });

    if (existingMember) {
      throw {
        status: HTTP_CONFLICT,
        message: "User is already a member of this case.",
      };
    }

    const caseMember = await prisma.$transaction(async (tx) => {
      const member = await tx.caseMember.create({
        data: {
          caseId,
          userId: user_id,
          assignedById,
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          case: {
            select: {
              id: true,
              caseNumber: true,
            },
          },
          role: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      });

      await createCaseHistory(tx, {
        caseId,
        action: "member-added",
        changedById: assignedById,
        fieldName: "CaseMember",
        oldValue: null,
        newValue: {
          user_id,
        },
        remarks: `${user.fullName} assigned to case`,
      });

      return member;
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_MEMBER_ADD,
      resourceType: "case_member",
      resourceId: caseMember.id,
      metadata: {
        case_id: caseId,
        user_id,
      },
    });

    createAndSendNotification({
      organizationId,
      recipientId: user_id,
      senderId: assignedById,
      title: "New Case Assigned",
      message: `You have been assigned to case "${existingCase.title || existingCase.caseNumber}"`,
      type: "case_assigned",
      entityType: "case",
      entityId: caseId,
      metadata: { caseId, caseNumber: existingCase.caseNumber },
    });

    return formatCaseMember(caseMember);
  } catch (error) {
    console.log(`Error adding case member: ${error.message}`);
    throw error;
  }
};

export const getCaseMemberByIdRepo = async (context) => {
  const { req } = context;
  try {
    const { id: memberId } = req.params;
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const member = await prisma.caseMember.findFirst({
      where: {
        id: memberId,
        case: {
          organizationId,
          deletedAt: null,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        case: {
          select: {
            id: true,
            caseNumber: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    if (!member) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case member record not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case-member",
      resourceId: String(member.id),
      metadata: { case_id: member.caseId, user_id: member.userId },
    });

    return formatCaseMember(member);
  } catch (error) {
    console.log(`Error getting case member: ${error.message}`);

    throw error;
  }
};

export const removeCaseMemberRepo = async (context) => {
  const { req } = context;
  try {
    const { id: memberId } = req.params;
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const existingMember = await prisma.caseMember.findFirst({
      where: {
        id: memberId,
        case: {
          organizationId,
          deletedAt: null,
        },
      },
    });

    if (!existingMember) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case member record not found.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.caseMember.delete({
        where: {
          id: memberId,
        },
      });

      await createCaseHistory(tx, {
        caseId: existingMember.caseId,
        action: "member-removed",
        changedById: userId,
        fieldName: "CaseMember",
        oldValue: {
          user_id: existingMember.userId,
        },
        newValue: null,
        remarks: "Removed member from case",
      });
    });

    createAndSendNotification({
      organizationId,
      recipientId: existingMember.userId,
      senderId: userId,
      title: "Removed from Case",
      message: `You were removed from case team`,
      type: "case_member_removed",
      entityType: "case",
      entityId: existingMember.caseId,
      metadata: { caseId: existingMember.caseId },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_MEMBER_REMOVE,
      resourceType: "case_member",
      resourceId: memberId,
      metadata: {
        case_id: existingMember.caseId,
        removed_user_id: existingMember.userId,
      },
    });

    return;
  } catch (error) {
    console.log(`Error removing case member: ${error.message}`);
    throw error;
  }
};

// To create a case document c-1
export const createCaseDocument = async (context) => {
  // Read Request
  const { req } = context;
  const { name, document_type, is_confidential, tags, expires_at, case_id } =
    req.body;
  const uploadedFile = req.file;
  const userId = await getUserId(req.headers);
  const organizationId = await getOrganizationId(req.headers);

  try {
    // Validate Organization
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    // Validate Case
    const caseData = await prisma.case.findFirst({
      where: {
        id: case_id,
        organizationId,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }
    // Get Organization Storage Configuration
    const storageConfig = await getOrganizationStorageConfig(organizationId);
    // Upload File
    const uploadResult = await uploadFile({
      file: uploadedFile,
      organizationId,
      storageConfig,
      baseDir: UPLOAD_BASE_DIRS.PRIVATE,
      finalDir: case_id,
    });
    let expiresAtDate = null;
    if (expires_at) {
      expiresAtDate = new Date();
      expiresAtDate.setDate(expiresAtDate.getDate() + Number(expires_at));
    }
    // Create Document
    const document = await prisma.caseDocument.create({
      data: {
        caseId: case_id,
        organizationId,
        name,
        storedName: uploadResult.filename,
        originalName: uploadResult.originalName,
        url: uploadResult.url,
        documentType: document_type || null,
        mimeType: uploadResult.mimeType,
        fileSize: uploadResult.fileSize,
        folderPath: uploadResult.folderPath,
        uploadedById: userId || null,
        versionNumber: 1,
        isConfidential: parseBoolean(is_confidential) ?? false,
        tags: tags ?? [],
        expiresAt: expiresAtDate,
        ocrText: null,
      },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Audit Log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_CREATE,
      resourceType: "case-document",
      resourceId: document.id,
      metadata: {
        caseId: document.caseId,
        documentName: document.name,
        documentType: document.documentType,
        fileSize: document.fileSize,
        mimeType: document.mimeType,
        isConfidential: document.isConfidential,
        tags: document.tags,
        expiresAt: document.expiresAt,
      },
    });

    // Response
    const viewUrl = getSecureDocumentUrl(document.id, "view");
    const downloadUrl = getSecureDocumentUrl(document.id, "download");
    return {
      id: document.id,
      case_id: document.caseId,
      organization_id: document.organizationId,
      name: document.name,
      original_name: document.originalName,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      document_type: document.documentType,
      mime_type: document.mimeType,
      file_size: document.fileSize,
      version_number: document.versionNumber,
      is_confidential: document.isConfidential,
      tags: document.tags,
      expires_at: getExpiresInDays(document.expiresAt),
      ocr_text: document.ocrText,
      uploaded_by: document.uploadedById,
      uploaded_by_name: document.uploadedBy?.fullName || null,
      created_at: document.createdAt,
      updated_at: document.updatedAt,
    };
  } catch (error) {
    console.error("Error creating case document:", error.message || error);
    throw error;
  }
};

export const syncCaseNextHearingDate = async (tx, caseId) => {
  const nextHearing = await tx.caseHearing.findFirst({
    where: {
      caseId,
      deletedAt: null,
      status: "scheduled",
      hearingDate: {
        gte: new Date(),
      },
    },
    orderBy: {
      hearingDate: "asc",
    },
    select: {
      hearingDate: true,
    },
  });

  await tx.case.update({
    where: { id: caseId },
    data: {
      nextHearingDate: nextHearing ? nextHearing.hearingDate : null,
    },
  });
};
export const syncCaseFromNextHearing = async (tx, caseId) => {
  const nextHearing = await tx.caseHearing.findFirst({
    where: {
      caseId,
      status: "scheduled",
      hearingDate: {
        gte: new Date(),
      },
    },
    orderBy: {
      hearingDate: "asc",
    },
    select: {
      hearingDate: true,
      courtName: true,
      courtNumber: true,
      judgeName: true,
    },
  });

  await tx.case.update({
    where: {
      id: caseId,
    },
    data: {
      courtName: nextHearing?.courtName ?? null,
      courtNumber: nextHearing?.courtNumber ?? null,
      judgeName: nextHearing?.judgeName ?? null,
      nextHearingDate: nextHearing?.hearingDate ?? null,
    },
  });

  return nextHearing;
};

export const formatCaseHearing = (hearing) => ({
  id: hearing.id,
  organization_id: hearing.organizationId,
  case_id: hearing.caseId,
  case_number: hearing.case?.caseNumber || null,
  case_title: hearing.case?.title || null,
  hearing_number: hearing.hearingNumber,
  hearing_date: hearing.hearingDate,
  hearing_time: hearing.hearingTime,
  status: hearing.status,
  hearing_type: hearing.hearingType,
  court_name: hearing.courtName,
  court_number: hearing.courtNumber,
  court_room: hearing.courtRoom,
  judge_name: hearing.judgeName,
  bench_name: hearing.benchName,
  purpose: hearing.purpose,
  agenda: hearing.agenda,
  description: hearing.description,
  outcome: hearing.outcome,
  order_details: hearing.orderDetails,
  adjournment_reason: hearing.adjournmentReason,
  next_hearing_date: hearing.nextHearingDate,
  reminder_at: hearing.reminderAt,
  reminder_sent: hearing.reminderSent,
  notes: hearing.notes,
  created_by_id: hearing.createdById,
  created_by_name: hearing.createdBy?.fullName || null,
  updated_by_id: hearing.updatedById,
  updated_by_name: hearing.updatedBy?.fullName || null,
  created_at: hearing.createdAt,
  updated_at: hearing.updatedAt,
});

export const createCaseHearing = async (context) => {
  const { req } = context;
  const {
    case_id: caseId,
    hearing_date,
    hearing_time,
    status,
    hearing_type,
    court_name,
    court_number,
    court_room,
    judge_name,
    bench_name,
    purpose,
    agenda,
    description,
    outcome,
    order_details,
    adjournment_reason,
    next_hearing_date,
    reminder_at,
    reminder_sent,
    notes,
  } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    const hearing = await prisma.$transaction(async (tx) => {
      const lastHearing = await tx.caseHearing.findFirst({
        where: {
          caseId,
          organizationId,
          deletedAt: null,
        },
        orderBy: {
          hearingNumber: "desc",
        },
        select: {
          hearingNumber: true,
        },
      });

      const nextHearingNumber =
        lastHearing?.hearingNumber != null ? lastHearing.hearingNumber + 1 : 1;

      const created = await tx.caseHearing.create({
        data: {
          organizationId,
          caseId,
          hearingNumber: nextHearingNumber,

          hearingDate: new Date(hearing_date),
          hearingTime: hearing_time ? new Date(hearing_time) : null,

          status: status || "scheduled",
          hearingType: hearing_type || "general",

          courtName: court_name || null,
          courtNumber: court_number || null,
          courtRoom: court_room || null,
          judgeName: judge_name || null,
          benchName: bench_name || null,

          purpose: purpose || null,
          agenda: agenda || null,
          description: description || null,
          outcome: outcome || null,
          orderDetails: order_details || null,
          adjournmentReason: adjournment_reason || null,

          nextHearingDate: next_hearing_date
            ? new Date(next_hearing_date)
            : null,

          reminderAt: reminder_at
            ? new Date(reminder_at)
            : new Date(new Date(hearing_date).getTime() - 48 * 60 * 60 * 1000),
          reminderSent: reminder_sent ?? false,
          notes: notes || null,

          createdById: userId,
        },

        include: {
          case: {
            select: {
              id: true,
              caseNumber: true,
              title: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
          updatedBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      await syncCaseFromNextHearing(tx, caseId);

      return created;
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_CREATE,
      resourceType: "case",
      resourceId: caseId,
      metadata: {
        hearingId: hearing.id,
        hearingNumber: hearing.hearingNumber,
        hearingDate: hearing_date,
        courtName: court_name,
      },
    });

    return formatCaseHearing(hearing);
  } catch (error) {
    console.error("Error creating case hearing:", error);
    throw error;
  }
};
export const getCaseHearings = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;
  let { page, size, sort, status, hearing_type, date_from, date_to, search } =
    req.query || {};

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

    const caseData = await prisma.case.findFirst({
      where: { id: caseId, organizationId, deletedAt: null },
    });

    if (!caseData) {
      throw { status: HTTP_NOT_FOUND, message: "Case not found." };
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
      caseId,
      organizationId,
      deletedAt: null,
    };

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
      resourceType: "case-hearing",
      resourceId: caseId,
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
    console.error("Error getting case hearings:", error);
    throw error;
  }
};

export const getCaseHearingById = async (context) => {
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
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        updatedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!hearing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Hearing not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_VIEW,
      resourceType: "hearing",
      resourceId: hearing.id,
      metadata: { caseId: hearing.caseId },
    });

    return formatCaseHearing(hearing);
  } catch (error) {
    console.error("Error getting case hearing:", error);
    throw error;
  }
};

export const updateCaseHearing = async (context) => {
  const { req } = context;
  const { caseId, id } = req.params;
  const {
    hearing_number,
    hearing_date,
    hearing_time,
    status,
    hearing_type,
    court_name,
    court_number,
    court_room,
    judge_name,
    bench_name,
    purpose,
    agenda,
    description,
    outcome,
    order_details,
    adjournment_reason,
    next_hearing_date,
    reminder_at,
    reminder_sent,
    notes,
  } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Organization context is required.",
      };
    }

    const existing = await prisma.caseHearing.findFirst({
      where: { id, caseId, organizationId, deletedAt: null },
    });

    if (!existing) {
      throw { status: HTTP_NOT_FOUND, message: "Hearing not found." };
    }

    const newHearingDate = hearing_date ? new Date(hearing_date) : existing.hearingDate;
    const hearingDateChanged = hearing_date && new Date(hearing_date).getTime() !== new Date(existing.hearingDate).getTime();

    let updatedReminderAt = existing.reminderAt;
    if (reminder_at !== undefined) {
      updatedReminderAt = reminder_at ? new Date(reminder_at) : null;
    } else if (hearingDateChanged || !existing.reminderAt) {
      updatedReminderAt = new Date(newHearingDate.getTime() - 48 * 60 * 60 * 1000);
    }

    let updatedReminderSent = existing.reminderSent;
    if (reminder_sent !== undefined) {
      updatedReminderSent = Boolean(reminder_sent);
    } else if (hearingDateChanged) {
      updatedReminderSent = false;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.caseHearing.update({
        where: { id },
        data: {
          hearingNumber:
            hearing_number !== undefined
              ? hearing_number
                ? parseInt(hearing_number)
                : null
              : existing.hearingNumber,
          hearingDate: hearing_date
            ? new Date(hearing_date)
            : existing.hearingDate,
          hearingTime:
            hearing_time !== undefined
              ? hearing_time
                ? new Date(hearing_time)
                : null
              : existing.hearingTime,
          status: status || existing.status,
          hearingType: hearing_type || existing.hearingType,
          courtName:
            court_name !== undefined ? court_name || null : existing.courtName,
          courtNumber:
            court_number !== undefined
              ? court_number || null
              : existing.courtNumber,
          courtRoom:
            court_room !== undefined ? court_room || null : existing.courtRoom,
          judgeName:
            judge_name !== undefined ? judge_name || null : existing.judgeName,
          benchName:
            bench_name !== undefined ? bench_name || null : existing.benchName,
          purpose: purpose !== undefined ? purpose || null : existing.purpose,
          agenda: agenda !== undefined ? agenda || null : existing.agenda,
          description:
            description !== undefined
              ? description || null
              : existing.description,
          outcome: outcome !== undefined ? outcome || null : existing.outcome,
          orderDetails:
            order_details !== undefined
              ? order_details || null
              : existing.orderDetails,
          adjournmentReason:
            adjournment_reason !== undefined
              ? adjournment_reason || null
              : existing.adjournmentReason,
          nextHearingDate:
            next_hearing_date !== undefined
              ? next_hearing_date
                ? new Date(next_hearing_date)
                : null
              : existing.nextHearingDate,
          reminderAt: updatedReminderAt,
          reminderSent: updatedReminderSent,
          notes: notes !== undefined ? notes || null : existing.notes,
          updatedById: userId,
        },
        include: {
          case: { select: { id: true, caseNumber: true, title: true } },
          createdBy: { select: { id: true, fullName: true } },
          updatedBy: { select: { id: true, fullName: true } },
        },
      });

      await syncCaseFromNextHearing(tx, caseId);
      return result;
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_UPDATE,
      resourceType: "case",
      resourceId: caseId,
      metadata: {
        hearingId: id,
        status: updated.status,
      },
    });

    return formatCaseHearing(updated);
  } catch (error) {
    console.error("Error updating case hearing:", error);
    throw error;
  }
};

export const deleteCaseHearing = async (context) => {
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

    // Get the hearing from DB first.
    // caseId should come from the database, not be trusted from the URL.
    const existing = await prisma.caseHearing.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        caseId: true,
      },
    });

    if (!existing) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Hearing not found.",
      };
    }

    const caseId = existing.caseId;

    await prisma.$transaction(async (tx) => {
      await tx.caseHearing.update({
        where: {
          id: existing.id,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // caseId comes directly from the hearing record
      await syncCaseNextHearingDate(tx, caseId);
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.HEARING_DELETE,
      resourceType: "case",
      resourceId: caseId,
      metadata: {
        hearingId: existing.id,
      },
    });

    return;
  } catch (error) {
    console.error("Error deleting case hearing:", error);
    throw error;
  }
};

/**
 * Get all documents for a specific case.
 */
export const getCaseDocuments = async (context) => {
  const { req } = context;
  const { caseId } = req.params;
  let { page, size, sort, search, documentType } = req.query || {};
  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      name: "name",
      original_name: "originalName",
      document_type: "documentType",
      mime_type: "mimeType",
      file_size: "fileSize",
      version_number: "versionNumber",
      is_confidential: "isConfidential",
      expires_at: "expiresAt",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization specific resources.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        caseNumber: true,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    let orderBy = {
      createdAt: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      const prismaField = sortFieldMap[field];

      if (prismaField) {
        orderBy = {
          [prismaField]: order,
        };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      caseId,
      organizationId,
    };

    if (documentType) {
      where.documentType = documentType;
    }

    if (search?.trim()) {
      where.OR = [
        {
          name: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          originalName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // Count first
    const total = await prisma.caseDocument.count({
      where,
    });

    //fetch data
    const documents = await prisma.caseDocument.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        _count: {
          select: {
            versions: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      if (documentType) {
        params.set("documentType", documentType);
      }

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      case_id: "CASE ID",
      case_title: "CASE TITLE",
      case_number: "CASE NUMBER",
      organization_id: "ORGANIZATION ID",
      name: "NAME",
      original_name: "ORIGINAL NAME",
      stored_name: "STORED NAME",
      url: "URL",
      document_type: "DOCUMENT TYPE",
      mime_type: "MIME TYPE",
      file_size: "FILE SIZE",
      folder_path: "FOLDER PATH",
      uploaded_by_id: "UPLOADED BY ID",
      uploaded_by: "UPLOADED BY",
      version_number: "VERSION NUMBER",
      version_count: "VERSION COUNT",
      is_confidential: "IS CONFIDENTIAL",
      tags: "TAGS",
      expires_at: "EXPIRES AT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      deleted_at: "DELETED AT",
    };
    if (!documents) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case documents not found.",
      };
    }

    const transformedCaseDocument = documents.map((document) => {
      const viewUrl = getSecureDocumentUrl(document.id, "view");
      const downloadUrl = getSecureDocumentUrl(document.id, "download");
      return {
        id: document.id,
        case_id: document.caseId,
        case_title: caseData.title,
        case_number: caseData.caseNumber,
        organization_id: document.organizationId,
        name: document.name,
        original_name: document.originalName,
        url: viewUrl,
        view_url: viewUrl,
        download_url: downloadUrl,
        document_type: document.documentType,
        mime_type: document.mimeType,
        file_size: document.fileSize,
        uploaded_by_id: document.uploadedById,
        uploaded_by: document.uploadedBy?.fullName || null,
        version_number: document.versionNumber,
        version_count: document._count?.versions ?? 1,
        is_confidential: document.isConfidential,
        tags: document.tags,
        expires_at: getExpiresInDays(document.expiresAt),
        created_at: document.createdAt,
        updated_at: document.updatedAt,
        deleted_at: document.deletedAt,
      };
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "case-document",
      resourceId: caseId,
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
      items: transformedCaseDocument,
      columns,
    };
  } catch (error) {
    console.error("Error getting case documents:", error);
    throw error;
  }
};

export const getCaseTasks = async (context) => {
  const { req } = context;
  const { caseId } = req.params;
  let {
    page,
    size,
    sort,
    status,
    priority,
    assigned_to,
    category_id,
    parent_task_id,
    stage,
    billable,
    due_date_start,
    due_date_end,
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
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Validate case
    const caseData = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        caseNumber: true,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }
    const sortFieldMap = {
      title: "title",
      task_number: "taskNumber",
      status: "status",
      priority: "priority",
      progress: "progress",
      stage: "stage",
      start_date: "startDate",
      due_date: "dueDate",
      estimated_hours: "estimatedHours",
      billable: "billable",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { createdAt: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      if (!sortFieldMap[field]) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [sortFieldMap[field]]: order,
      };
    }

    const where = {
      organizationId,
      caseId,
      deletedAt: null,
      parentTaskId: null,
    };

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigned_to) where.assignedToId = assigned_to;
    if (category_id) where.categoryId = category_id;
    if (stage) where.stage = stage;

    if (billable !== undefined) {
      where.billable = billable === "true";
    }

    if (search?.trim()) {
      where.OR = [
        {
          title: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          taskNumber: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    if (due_date_start || due_date_end) {
      where.dueDate = {};

      if (due_date_start) {
        where.dueDate.gte = new Date(due_date_start);
      }

      if (due_date_end) {
        where.dueDate.lte = new Date(due_date_end);
      }
    }

    const total = await prisma.task.count({ where });

    const tasks = await prisma.task.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        attachments: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        assignedTo: {
          select: {
            id: true,
            fullName: true,
          },
        },
        assignedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;
    const columns = {
      id: "ID",
      title: "TITLE",
      description: "DESCRIPTION",
      task_number: "TASK NUMBER",
      status: "STATUS",
      priority: "PRIORITY",
      progress: "PROGRESS",
      case_id: "CASE ID",
      case_title: "CASE TITLE",
      case_number: "CASE NUMBER",
      category_id: "CATEGORY ID",
      category_name: "CATEGORY NAME",
      assigned_to: "ASSIGNED TO ID",
      assigned_to_name: "ASSIGNED TO",
      assigned_by: "ASSIGNED BY ID",
      assigned_by_name: "ASSIGNED BY",
      created_by: "CREATED BY ID",
      created_by_name: "CREATED BY",
      parent_task: "PARENT TASK ID",
      parent_task_title: "PARENT TASK TITLE",
      start_date: "START DATE",
      due_date: "DUE DATE",
      estimated_hours: "ESTIMATED HOURS",
      billable: "BILLABLE",
      labels: "LABELS",
      color: "COLOR",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      attachment: "ATTACHMENT",
    };

    const items = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      task_number: task.taskNumber,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      case_id: caseData.id,
      case_title: caseData.title,
      case_number: caseData.caseNumber,
      category_id: task.category?.id ?? null,
      category_name: task.category?.name ?? null,
      assigned_to: task.assignedTo?.id ?? null,
      assigned_to_name: task.assignedTo?.fullName ?? null,
      assigned_by: task.assignedBy?.id ?? null,
      assigned_by_name: task.assignedBy?.fullName ?? null,
      created_by: task.createdBy?.id ?? null,
      created_by_name: task.createdBy?.fullName ?? null,
      parent_task: task.parentTask?.id ?? null,
      parent_task_title: task.parentTask?.title ?? null,
      start_date: task.startDate,
      due_date: task.dueDate,
      estimated_hours: task.estimatedHours,
      billable: task.billable,
      labels: task.labels,
      color: task.color,
      created_at: task.createdAt,
      updated_at: task.updatedAt,

      attachment:
        task.attachments.length > 0
          ? {
              id: task.attachments[0].id,
              file_name: task.attachments[0].fileName,
              original_name: task.attachments[0].originalName,
              stored_name: task.attachments[0].storedName,
              url: task.attachments[0].url,
            }
          : null,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "case-task",
      resourceId: caseId,
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting case tasks:", error);
    throw error;
  }
};

export const getCaseTask = async (context) => {
  const { req } = context;
  const { caseId, id } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const task = await prisma.task.findFirst({
      where: {
        id,
        caseId,
        organizationId,
        deletedAt: null,
      },
      include: {
        attachments: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },

        assignedTo: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        assignedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },

        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },

        parentTask: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!task) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Task not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_VIEW,
      resourceType: "task",
      resourceId: task.id,
      metadata: { caseId, title: task.title, taskNumber: task.taskNumber },
    });
    if (task.parentTaskId === null) {
      let { page, size, sort } = req.query;
      const sortFieldMap = {
        title: "title",
        task_number: "taskNumber",
        description: "description",
        status: "status",
        priority: "priority",
        progress: "progress",
        stage: "stage",
        start_date: "startDate",
        due_date: "dueDate",
        estimated_hours: "estimatedHours",
        billable: "billable",
        organization_id: "organizationId",
        case_id: "caseId",
        category_id: "categoryId",
        assigned_to: "assignedToId",
        created_at: "createdAt",
        updated_at: "updatedAt",
      };
      page = parseInt(page) || 1;
      size = parseInt(size) || 10;
      const skip = (page - 1) * size;
      let orderBy = { createdAt: "desc" };

      if (sort) {
        const order = sort.startsWith("-") ? "desc" : "asc";
        const field = sort.replace("-", "");
        const prismaField = sortFieldMap[field];

        if (!prismaField) {
          throw {
            status: HTTP_BAD_REQUEST,
            message: `Invalid sort field: ${field}`,
          };
        }

        orderBy = {
          [prismaField]: order,
        };
      }

      const total = await prisma.task.count({
        where: {
          parentTaskId: task.id,
          caseId,
          organizationId,
          deletedAt: null,
        },
      });

      const subtasks = await prisma.task.findMany({
        where: {
          parentTaskId: task.id,
          caseId,
          organizationId,
          deletedAt: null,
        },
        skip,
        take: size,
        orderBy,
        include: {
          attachments: true,
          category: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          assignedTo: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          assignedBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          case: {
            select: {
              id: true,
              title: true,
            },
          },
          parentTask: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      });

      const lastPage = Math.ceil(total / size) || 1;

      const buildQuery = (newPage) => {
        const params = new URLSearchParams();
        params.set("page", newPage);
        params.set("size", size);
        if (sort) {
          params.set("sort", sort);
        }
        return `/cases/${caseId}/tasks/${id}?${params.toString()}`;
      };

      const parent_task = {
        id: task.id,
        title: task.title,
        description: task.description,
        task_number: task.taskNumber,
        status: task.status,
        priority: task.priority,
        progress: task.progress,
        organization_id: task.organizationId,
        case_id: task.case?.id ?? null,
        case_name: task.case?.title ?? null,
        category_id: task.category?.id ?? null,
        category_name: task.category?.name ?? null,
        category_slug: task.category?.slug ?? null,
        assigned_to: task.assignedTo?.id ?? null,
        assigned_to_name: task.assignedTo?.fullName ?? null,
        assigned_by: task.assignedBy?.id ?? null,
        assigned_by_name: task.assignedBy?.fullName ?? null,
        created_by: task.createdBy?.id ?? null,
        created_by_name: task.createdBy?.fullName ?? null,
        start_date: task.startDate,
        due_date: task.dueDate,
        completed_at: task.completedAt,
        estimated_hours: task.estimatedHours,
        actual_hours: task.actualHours,
        billable: task.billable,
        hourly_rate: task.hourlyRate,
        estimated_cost: task.estimatedCost,
        actual_cost: task.actualCost,
        reminder_at: task.reminderAt,
        reminder_sent: task.reminderSent,
        recurrence_type: task.recurrenceType,
        recurrence_rule: task.recurrenceRule,
        stage: task.stage,
        sort_order: task.sortOrder,
        is_private: task.isPrivate,
        is_archived: task.isArchived,
        labels: task.labels,
        color: task.color,
        created_at: task.createdAt,
        updated_at: task.updatedAt,
        attachment:
          task.attachments?.length > 0
            ? {
                id: task.attachments[0].id,
                file_name: task.attachments[0].fileName,
                original_name: task.attachments[0].originalName,
                stored_name: task.attachments[0].storedName,
                url: task.attachments[0].url,
                mime_type: task.attachments[0].mimeType,
                file_size: task.attachments[0].fileSize,
                uploaded_by: task.attachments[0].uploadedById,
                created_at: task.attachments[0].createdAt,
              }
            : null,
      };
      const items = subtasks.map((subtask) => ({
        id: subtask.id,
        title: subtask.title,
        description: subtask.description,
        task_number: subtask.taskNumber,
        status: subtask.status,
        priority: subtask.priority,
        progress: subtask.progress,
        organization_id: subtask.organizationId,
        case_id: subtask.case?.id ?? null,
        case_name: subtask.case?.title ?? null,
        category_id: subtask.category?.id ?? null,
        category_name: subtask.category?.name ?? null,
        category_slug: subtask.category?.slug ?? null,
        parent_task: subtask.parentTask?.id ?? null,
        parent_task_name: subtask.parentTask?.title ?? null,
        assigned_to: subtask.assignedTo?.id ?? null,
        assigned_to_name: subtask.assignedTo?.fullName ?? null,
        assigned_by: subtask.assignedBy?.id ?? null,
        assigned_by_name: subtask.assignedBy?.fullName ?? null,
        created_by: subtask.createdBy?.id ?? null,
        created_by_name: subtask.createdBy?.fullName ?? null,
        start_date: subtask.startDate,
        due_date: subtask.dueDate,
        completed_at: subtask.completedAt,
        estimated_hours: subtask.estimatedHours,
        actual_hours: subtask.actualHours,
        billable: subtask.billable,
        hourly_rate: subtask.hourlyRate,
        estimated_cost: subtask.estimatedCost,
        actual_cost: subtask.actualCost,
        reminder_at: subtask.reminderAt,
        reminder_sent: subtask.reminderSent,
        recurrence_type: subtask.recurrenceType,
        recurrence_rule: subtask.recurrenceRule,
        stage: subtask.stage,
        sort_order: subtask.sortOrder,
        is_private: subtask.isPrivate,
        is_archived: subtask.isArchived,
        labels: subtask.labels,
        color: subtask.color,
        created_at: subtask.createdAt,
        updated_at: subtask.updatedAt,
        attachment:
          subtask.attachments?.length > 0
            ? {
                id: subtask.attachments[0].id,
                file_name: subtask.attachments[0].fileName,
                original_name: subtask.attachments[0].originalName,
                stored_name: subtask.attachments[0].storedName,
                url: subtask.attachments[0].url,
                mime_type: subtask.attachments[0].mimeType,
                file_size: subtask.attachments[0].fileSize,
                uploaded_by: subtask.attachments[0].uploadedById,
                created_at: subtask.attachments[0].createdAt,
              }
            : null,
      }));
      const columns = {
        id: "ID",
        title: "TITLE",
        description: "DESCRIPTION",
        task_number: "TASK NUMBER",
        status: "STATUS",
        priority: "PRIORITY",
        progress: "PROGRESS",
        organization_id: "ORGANIZATION ID",
        case_id: "CASE ID",
        case_name: "CASE NAME",
        category_id: "CATEGORY ID",
        category_name: "CATEGORY NAME",
        category_slug: "CATEGORY SLUG",
        parent_task: "PARENT TASK ID",
        parent_task_name: "PARENT TASK NAME",
        assigned_to: "ASSIGNED TO",
        assigned_to_name: "ASSIGNED TO NAME",
        assigned_by: "ASSIGNED BY",
        assigned_by_name: "ASSIGNED BY NAME",
        created_by: "CREATED BY",
        created_by_name: "CREATED BY NAME",
        start_date: "START DATE",
        due_date: "DUE DATE",
        completed_at: "COMPLETED AT",
        estimated_hours: "ESTIMATED HOURS",
        actual_hours: "ACTUAL HOURS",
        billable: "BILLABLE",
        hourly_rate: "HOURLY RATE",
        estimated_cost: "ESTIMATED COST",
        actual_cost: "ACTUAL COST",
        reminder_at: "REMINDER AT",
        reminder_sent: "REMINDER SENT",
        recurrence_type: "RECURRENCE TYPE",
        recurrence_rule: "RECURRENCE RULE",
        stage: "STAGE",
        sort_order: "SORT ORDER",
        is_private: "PRIVATE",
        is_archived: "ARCHIVED",
        labels: "LABELS",
        color: "COLOR",
        created_at: "CREATED AT",
        updated_at: "UPDATED AT",
        attachment: "ATTACHMENT",
      };
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
          next_page_url: page < lastPage ? buildQuery(page + 1) : null,
          prev_page_url: page > 1 ? buildQuery(page - 1) : null,
        },
        parent_task,
        items,
        columns,
      };
    }

    return {
      id: task.id,
      title: task.title,
      description: task.description,
      task_number: task.taskNumber,
      status: task.status,
      priority: task.priority,
      progress: task.progress,
      organization_id: task.organizationId,
      case_id: task.case?.id ?? null,
      category_id: task.category?.id ?? null,
      category: task.category?.name ?? null,
      category_slug: task.category?.slug ?? null,
      case: task.case?.title ?? null,
      parent_task: task.parentTask?.id ?? null,
      parent_task_name: task.parentTask?.title ?? null,
      assigned_to: task.assignedTo?.id ?? null,
      assigned_to_name: task.assignedTo?.fullName ?? null,
      assigned_by: task.assignedBy?.id ?? null,
      assigned_by_name: task.assignedBy?.fullName ?? null,
      created_by: task.createdBy?.id ?? null,
      created_by_name: task.createdBy?.fullName ?? null,
      start_date: task.startDate,
      due_date: task.dueDate,
      completed_at: task.completedAt,
      estimated_hours: task.estimatedHours,
      actual_hours: task.actualHours,
      billable: task.billable,
      hourly_rate: task.hourlyRate,
      estimated_cost: task.estimatedCost,
      actual_cost: task.actualCost,
      reminder_at: task.reminderAt,
      reminder_sent: task.reminderSent,
      recurrence_type: task.recurrenceType,
      recurrence_rule: task.recurrenceRule,
      stage: task.stage,
      sort_order: task.sortOrder,
      is_private: task.isPrivate,
      is_archived: task.isArchived,
      labels: task.labels,
      color: task.color,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      attachment:
        task.attachments?.length > 0
          ? {
              id: task.attachments[0].id,
              file_name: task.attachments[0].fileName,
              original_name: task.attachments[0].originalName,
              stored_name: task.attachments[0].storedName,
              url: task.attachments[0].url,
              mime_type: task.attachments[0].mimeType,
              file_size: task.attachments[0].fileSize,
              uploaded_by: task.attachments[0].uploadedById,
              created_at: task.attachments[0].createdAt,
            }
          : null,
    };
  } catch (error) {
    console.error("Error getting task:", error);
    throw error;
  }
};

// ===== VERSION MANAGEMENT =====

/**
 * Auto-cleanup: delete oldest versions beyond the org's maxDocumentVersions cap.
 */
export const autoCleanupVersions = async (documentId, organizationId) => {
  try {
    // Get org's max version setting
    const orgSettings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
      select: { maxDocumentVersions: true },
    });

    const maxVersions = orgSettings?.maxDocumentVersions || 10;

    // Count current versions
    const versionCount = await prisma.documentVersion.count({
      where: { documentId },
    });

    if (versionCount <= maxVersions) return;

    // Find versions to delete (oldest first, beyond cap)
    const versionsToDelete = await prisma.documentVersion.findMany({
      where: { documentId },
      orderBy: { versionNumber: "asc" },
      take: versionCount - maxVersions,
    });

    // Delete physical files and DB records
    const storageConfig = await getStorageConfigByOrgId(organizationId);
    for (const version of versionsToDelete) {
      if (version.folderPath) {
        try {
          const filePath = `${version.folderPath}/${version.name}`;
          await storageService.delete(filePath, storageConfig);
        } catch (fileError) {
          console.error(
            `Error deleting version file ${version.id}:`,
            fileError.message,
          );
        }
      }

      await prisma.documentVersion.delete({ where: { id: version.id } });
    }

    console.log(
      `Auto-cleanup: deleted ${versionsToDelete.length} old version(s) for document ${documentId}`,
    );
  } catch (error) {
    console.error("Error in version auto-cleanup:", error.message || error);
  }
};

/**
 * Get all versions for a document.
 */
export const getDocumentVersions = async (context) => {
  const { req } = context;
  const { id: caseId, docId } = req.params;
  let { page, size, sort, search } = req.query || {};
  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    const document = await prisma.caseDocument.findFirst({
      where: {
        id: docId,
        caseId,
        organizationId,
      },
      select: {
        id: true,
        name: true,
        versionNumber: true,
      },
    });

    if (!document) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }

    const sortFieldMap = {
      version_number: "versionNumber",
      name: "name",
      file_size: "fileSize",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = {
      versionNumber: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    const where = {
      documentId: docId,
    };

    if (search?.trim()) {
      where.OR = [
        {
          name: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          originalName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          changeNote: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.documentVersion.count({
        where,
      }),

      prisma.documentVersion.findMany({
        where,
        skip,
        take: size,
        orderBy,
        include: {
          uploadedBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      }),
    ]);

    const lastPage = Math.ceil(total / size);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-version_number");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      version_number: "Version",
      name: "Name",
      url: "URL",
      file_size: "File Size",
      mime_type: "MIME Type",
      original_name: "Original Name",
      folder_path: "Folder Path",
      change_note: "Change Note",
      uploaded_by_id: "Uploaded By ID",
      uploaded_by: "Uploaded By",
      created_at: "Created At",
      updated_at: "Updated At",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "document-version",
      resourceId: docId,
      metadata: { page, size, total },
    });

    return {
      document: {
        id: document.id,
        name: document.name,
        current_version: document.versionNumber,
      },

      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },

      items: rows.map((version) => ({
        id: version.id,
        version_number: version.versionNumber,
        name: version.name,
        url: version.url,
        file_size: version.fileSize,
        mime_type: version.mimeType,
        original_name: version.originalName,
        folder_path: version.folderPath,
        change_note: version.changeNote,
        uploaded_by_id: version.uploadedById,
        uploaded_by: version.uploadedBy?.fullName ?? null,
        created_at: version.createdAt,
        updated_at: version.updatedAt,
      })),

      columns,
    };
  } catch (error) {
    console.error("Error getting document versions:", error);
    throw error;
  }
};

// ===== CASE NOTES / INTERNAL COMMENTS =====

export const createCaseNote = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;
  const { content } = req.body;

  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }
    const caseData = await prisma.case.findFirst({
      where: { id: caseId, organizationId },
    });
    if (!caseData) throw { status: HTTP_NOT_FOUND, message: "Case not found." };

    const note = await prisma.caseNote.create({
      data: {
        content,
        caseId,
        organizationId,
        createdById: userId || null,
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_NOTE_CREATE,
      resourceType: "case-note",
      resourceId: note.id,
      metadata: { caseId, contentLength: content.length },
    });

    return {
      id: note.id,
      caseId: note.caseId,
      organizationId: note.organizationId,
      title: note.title,
      content: note.content,
      noteType: note.noteType,
      isPrivate: note.isPrivate,
      createdById: note.createdById,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      deletedAt: note.deletedAt,
    };
  } catch (error) {
    console.error("Error creating case note:", error);
    throw error;
  }
};

/**
 * Get all notes for a specific case.
 */
export const getCaseNotes = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;
  try {
    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        caseNumber: true,
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    const sortFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
      content: "content",
    };

    let orderBy = {
      createdAt: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    const where = {
      caseId,
      organizationId,
      deletedAt: null,
    };

    if (search?.trim()) {
      where.OR = [
        {
          content: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          createdBy: {
            fullName: {
              contains: search.trim(),
              mode: "insensitive",
            },
          },
        },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.caseNote.count({
        where,
      }),

      prisma.caseNote.findMany({
        where,
        skip,
        take: size,
        orderBy,
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      }),
    ]);

    const lastPage = Math.ceil(total / size);

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      content: "Content",
      case_id: "Case ID",
      created_by_id: "Created By ID",
      created_by: "Created By",
      created_at: "Created At",
      updated_at: "Updated At",
    };

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TASK_NOTE_VIEW,
      resourceType: "case-note",
      resourceId: caseId,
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
      id: caseData.id,
      title: caseData.title,
      case_number: caseData.caseNumber,

      items: rows.map((note) => ({
        id: note.id,
        content: note.content,
        case_id: note.caseId,
        created_by_id: note.createdBy?.id ?? null,
        created_by: note.createdBy?.fullName ?? null,
        created_at: note.createdAt,
        updated_at: note.updatedAt,
      })),

      columns,
    };
  } catch (error) {
    console.error("Error getting case notes:", error);
    throw error;
  }
};
/**
 * Get case history with pagination and filters.
 */
export const getCaseHistory = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;
  let { page, size, sort, search, action, changedById, startDate, endDate } =
    req.query || {};

  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 20;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      case_id: "caseId",
      action: "action",
      changed_by_id: "changedById",
      field_name: "fieldName",
      remarks: "remarks",
      created_at: "createdAt",
    };
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const caseExists = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!caseExists) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }
    let orderBy = {
      createdAt: "desc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (prismaField) {
        orderBy = {
          [prismaField]: order,
        };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      caseId,
    };

    if (action?.trim()) {
      where.action = {
        contains: action.trim(),
        mode: "insensitive",
      };
    }

    if (changedById?.trim()) {
      where.changedById = changedById.trim();
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = new Date(startDate);
      }
      if (endDate) {
        where.createdAt.lte = new Date(endDate);
      }
    }

    if (search?.trim()) {
      where.OR = [
        {
          action: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          fieldName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          remarks: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          changedBy: {
            fullName: {
              contains: search.trim(),
              mode: "insensitive",
            },
          },
        },
      ];
    }

    const total = await prisma.caseHistory.count({
      where,
    });

    const histories = await prisma.caseHistory.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        changedBy: {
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
      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());
      if (action?.trim()) params.set("action", action.trim());
      if (changedById?.trim()) params.set("changedById", changedById.trim());
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      case_id: "CASE ID",
      action: "ACTION",
      changed_by_id: "CHANGED BY ID",
      changed_by: "CHANGED BY",
      field_name: "FIELD NAME",
      old_value: "OLD VALUE",
      new_value: "NEW VALUE",
      remarks: "REMARKS",
      created_at: "CREATED AT",
    };
    if (!histories || histories.length === 0) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case history not found.",
      };
    }
    const items = histories.map((history) => ({
      id: history.id,
      case_id: history.caseId,
      action: history.action,
      changed_by_id: history.changedById,
      changed_by: history.changedBy
        ? {
            id: history.changedBy.id,
            full_name: history.changedBy.fullName,
            email: history.changedBy.email,
          }
        : null,
      field_name: history.fieldName,
      old_value: history.oldValue,
      new_value: history.newValue,
      remarks: history.remarks,
      created_at: history.createdAt,
    }));
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case-history",
      resourceId: caseId,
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
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting case history:", error);
    throw error;
  }
};
/**
 * Get case history summary (stats)
 */
export const getCaseHistorySummary = async (context) => {
  const { req } = context;
  const { caseId } = req.params;

  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const caseData = await prisma.case.findFirst({
      where: { id: caseId, organizationId, deletedAt: null },
      select: { id: true },
    });

    if (!caseData) {
      throw { status: HTTP_NOT_FOUND, message: "Case not found." };
    }

    const [totalChanges, byAction, byUser, recentActivity] = await Promise.all([
      prisma.caseHistory.count({ where: { caseId } }),
      prisma.caseHistory.groupBy({
        by: ["action"],
        where: { caseId },
        _count: { action: true },
        orderBy: { _count: { action: "desc" } },
      }),
      prisma.caseHistory.groupBy({
        by: ["changedById"],
        where: { caseId },
        _count: { changedById: true },
        orderBy: { _count: { changedById: "desc" } },
        take: 10,
      }),
      prisma.caseHistory.findMany({
        where: { caseId },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { changedBy: { select: { id: true, fullName: true } } },
      }),
    ]);

    // Get user names for top contributors
    const userIds = byUser.map((u) => u.changedById);
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true },
    });
    const userMap = Object.fromEntries(users.map((u) => [u.id, u.fullName]));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case-history-summary",
      resourceId: caseId,
      metadata: { total_changes: totalChanges },
    });

    return {
      total_changes: totalChanges,
      by_action: byAction.map((a) => ({
        action: a.action,
        count: a._count.action,
      })),
      top_contributors: byUser.map((u) => ({
        user_id: u.changedById,
        user_name: userMap[u.changedById] || "Unknown",
        changes: u._count.changedById,
      })),
      recent_activity: recentActivity.map((h) => ({
        id: h.id,
        case_id: h.caseId,
        action: h.action,
        changed_by_id: h.changedById,
        field_name: h.fieldName,
        old_value: h.oldValue,
        new_value: h.newValue,
        remarks: h.remarks,
        created_at: h.createdAt,
        changed_by: h.changedBy.fullName,
      })),
    };
  } catch (error) {
    console.error("Error getting case history summary:", error);
    throw error;
  }
};

/**
 * Get case status history & flow (tracking status changes only)
 */
export const getCaseStatusHistory = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;

  try {
    let { page, size, sort } = req.query || {};
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const caseRecord = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        caseNumber: true,
        title: true,
        status: true,
      },
    });
    if (!caseRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }
    const sortFieldMap = {
      id: "id",
      action: "action",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };
    let orderBy = {
      createdAt: "desc",
    };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = {
          [prismaField]: order,
        };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }
    const where = {
      caseId,
      OR: [
        { action: "case-created" },
        { action: "status-update" },
        {
          fieldName: {
            in: ["Status", "status"],
            mode: "insensitive",
          },
        },
      ],
    };
    const total = await prisma.caseHistory.count({
      where,
    });
    const histories = await prisma.caseHistory.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        changedBy: {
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
      params.set("sort", sort || "-created_at");
      return `?${params.toString()}`;
    };
    const columns = {
      id: "ID",
      step: "STEP",
      action: "ACTION",
      from_status: "FROM STATUS",
      to_status: "TO STATUS",
      remarks: "REMARKS",
      created_at: "CREATED AT",
      changed_by: "CHANGED BY",
      changed_by_name: "CHANGED BY NAME",
    };
    const items = histories.map((h, index) => {
      let fromStatus = null;
      let toStatus = null;
      let actionType = h.action;
      if (h.action === "case-created") {
        fromStatus = null;
        if (h.newValue && typeof h.newValue === "object" && h.newValue.status) {
          toStatus = h.newValue.status;
        } else if (typeof h.newValue === "string") {
          toStatus = h.newValue;
        } else {
          toStatus = caseRecord.status;
        }
      } else {
        actionType = "status-change";
        fromStatus =
          typeof h.oldValue === "string"
            ? h.oldValue
            : h.oldValue?.status || h.oldValue;
        toStatus =
          typeof h.newValue === "string"
            ? h.newValue
            : h.newValue?.status || h.newValue;
      }
      return {
        id: h.id,
        step: skip + index + 1,
        action: actionType,
        from_status: fromStatus,
        to_status: toStatus,
        remarks: h.remarks,
        created_at: h.createdAt,
        changed_by: h.changedBy?.id ?? null,
        changed_by_name: h.changedBy?.fullName ?? null,
      };
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_VIEW,
      resourceType: "case-status-history",
      resourceId: caseId,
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
      case: {
        case_id: caseRecord.id,
        case_number: caseRecord.caseNumber,
        title: caseRecord.title,
        current_status: caseRecord.status,
        total_status_changes: total,
      },

      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting case status history:", error);
    throw error;
  }
};

/**
 * Get all time entries logged on tasks and subtasks for a case.
 */
export const getCaseTimeEntries = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;

  let { page, size, sort, search, billable, user_id } = req.query || {};

  page = parseInt(page) || 1;
  size = parseInt(size) || 10;
  const skip = (page - 1) * size;

  const sortFieldMap = {
    id: "id",
    start_time: "startTime",
    end_time: "endTime",
    duration: "duration",
    billable: "billable",
    created_at: "createdAt",
  };

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    // Verify case exists
    const caseRecord = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        caseNumber: true,
        title: true,
      },
    });

    if (!caseRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    let orderBy = { createdAt: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    // Filter TaskTimeEntry by tasks/subtasks linked to this case
    const where = {
      task: {
        organizationId,
        deletedAt: null,
        OR: [
          { caseId },
          { parentTask: { caseId } },
          { parentTask: { parentTask: { caseId } } },
        ],
      },
    };

    if (user_id) {
      where.userId = user_id;
    }

    if (billable !== undefined) {
      where.billable = billable === "true";
    }

    if (search?.trim()) {
      where.description = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    const total = await prisma.taskTimeEntry.count({
      where,
    });

    const entries = await prisma.taskTimeEntry.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        task: {
          select: {
            id: true,
            title: true,
            taskNumber: true,
          },
        },
        user: {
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
      if (sort) params.set("sort", sort);
      if (search?.trim()) params.set("search", search.trim());
      if (billable !== undefined) params.set("billable", billable);
      if (user_id) params.set("user_id", user_id);
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      case_id: "CASE ID",
      case_number: "CASE NUMBER",
      case_title: "CASE TITLE",
      task_id: "TASK ID",
      task_title: "TASK TITLE",
      task_number: "TASK NUMBER",
      user_id: "USER ID",
      user_name: "USER NAME",
      start_time: "START TIME",
      end_time: "END TIME",
      duration: "DURATION (MINUTES)",
      description: "DESCRIPTION",
      billable: "BILLABLE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!entries.length) {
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

    const items = entries.map((entry) => ({
      id: entry.id,
      case_id: caseRecord.id,
      case_number: caseRecord.caseNumber,
      case_title: caseRecord.title,
      task_id: entry.taskId,
      task_title: entry.task?.title || null,
      task_number: entry.task?.taskNumber || null,
      user_id: entry.userId,
      user_name: entry.user?.fullName || null,
      start_time: entry.startTime,
      end_time: entry.endTime,
      duration: entry.duration,
      description: entry.description,
      billable: entry.billable,
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
    }));

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TIME_ENTRY_VIEW,
      resourceType: "time-entry",
      resourceId: caseId,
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
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting case time entries:", error);
    throw error;
  }
};

/* =========================================================
   Case Milestones
   ========================================================= */

// GET single milestone by ID
export const getCaseMilestoneById = async (context) => {
  const { req } = context;
  try {
    const { milestoneId } = req.params;
    const organizationId = getOrganizationId(req.headers);

    const milestone = await prisma.caseMilestone.findFirst({
      where: {
        id: milestoneId,
        organizationId,
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
        completedBy: {
          select: { id: true, fullName: true },
        },
      },
    });

    if (!milestone) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_MILESTONE_VIEW,
      resourceType: "CaseMilestone",
      resourceId: milestone.id,
      metadata: {
        caseId: milestone.caseId,
        title: milestone.title,
        status: milestone.status,
      },
    });

    return {
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      description: milestone.description,
      status: milestone.status,
      due_date: milestone.dueDate,
      completed_at: milestone.completedAt,
      completed_by: milestone.completedBy?.id ?? null,
      completed_by_name: milestone.completedBy?.fullName ?? null,
      sort_order: milestone.sortOrder,
      created_by: milestone.createdBy.id,
      created_by_name: milestone.createdBy.fullName,
      created_at: milestone.createdAt,
      updated_at: milestone.updatedAt,
    };
  } catch (error) {
    console.error("Error getting case milestone by ID:", error.message);
    throw error;
  }
};

/**
 * GET milestones for a case (paginated)
 */
export const getCaseMilestones = async (context) => {
  const { req } = context;
  try {
    const { caseId } = req.params;

    let { page, size, sort, status } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 20;

    const skip = (page - 1) * size;

    // 2. Organization context
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    // 3. Verify case belongs to organization
    const caseRecord = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!caseRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    // 4. Sort field map
    const sortFieldMap = {
      id: "id",
      milestone_number: "milestoneNumber",
      title: "title",
      status: "status",
      due_date: "dueDate",
      completed_at: "completedAt",
      sort_order: "sortOrder",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = {
      sortOrder: "asc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    // 5. Where clause
    const where = {
      caseId,
    };

    if (status) {
      where.status = status;
    }

    // 6. Count
    const total = await prisma.caseMilestone.count({
      where,
    });

    // 7. Fetch milestones
    const milestones = await prisma.caseMilestone.findMany({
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
        completedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // 8. Pagination
    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "sort_order");

      if (status) {
        params.set("status", status);
      }

      return `?${params.toString()}`;
    };

    // 9. Columns
    const columns = {
      id: "ID",
      case_id: "CASE ID",
      milestone_number: "MILESTONE NUMBER",
      title: "TITLE",
      description: "DESCRIPTION",
      status: "STATUS",
      due_date: "DUE DATE",
      completed_at: "COMPLETED AT",
      completed_by: "COMPLETED BY",
      completed_by_name: "COMPLETED BY NAME",
      sort_order: "SORT ORDER",
      created_by: "CREATED BY",
      created_by_name: "CREATED BY NAME",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    // 10. Empty result
    if (!milestones || milestones.length === 0) {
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

    // 11. Transform response
    const items = milestones.map((milestone) => ({
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      description: milestone.description,
      status: milestone.status,
      due_date: milestone.dueDate,
      completed_at: milestone.completedAt,

      completed_by: milestone.completedBy?.id || null,
      completed_by_name: milestone.completedBy?.fullName || null,

      sort_order: milestone.sortOrder,

      created_by: milestone.createdBy?.id || null,
      created_by_name: milestone.createdBy?.fullName || null,

      created_at: milestone.createdAt,
      updated_at: milestone.updatedAt,
    }));

    // 12. Final response
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_MILESTONE_VIEW,
      resourceType: "CaseMilestone",
      resourceId: caseId,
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
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting case milestones:", error);

    throw error;
  }
};

// CREATE a milestone
export const createCaseMilestone = async (context) => {
  try {
    const { req } = context;
    const { caseId } = req.params;
    const userId = getUserId(req.headers);
    const organizationId = getOrganizationId(req.headers);

    const { title, description, due_date } = req.body || {};

    // Verify case belongs to the user's organization
    const caseRecord = await prisma.case.findFirst({
      where: { id: caseId, organizationId },
      select: { id: true },
    });

    if (!caseRecord) {
      const error = new Error("Case not found");
      error.status = 404;
      throw error;
    }

    // Auto-generate milestoneNumber and sortOrder
    const lastMilestone = await prisma.caseMilestone.findFirst({
      where: { caseId },
      orderBy: { milestoneNumber: "desc" },
      select: { milestoneNumber: true, sortOrder: true },
    });

    const milestoneNumber = (lastMilestone?.milestoneNumber || 0) + 1;

    const maxSortOrder = await prisma.caseMilestone.findFirst({
      where: { caseId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });

    const sortOrder = (maxSortOrder?.sortOrder || 0) + 1;

    const milestone = await prisma.caseMilestone.create({
      data: {
        caseId,
        organizationId,
        milestoneNumber,
        title,
        description: description || null,
        dueDate: due_date ? new Date(due_date) : null,
        sortOrder,
        createdById: userId,
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_CREATE,
      resourceType: "CaseMilestone",
      resourceId: milestone.id,
      metadata: {
        caseId,
        milestoneNumber,
        title,
      },
    });

    return {
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      description: milestone.description,
      status: milestone.status,
      due_date: milestone.dueDate,
      completed_at: milestone.completedAt,
      completed_by: null,
      sort_order: milestone.sortOrder,
      created_by: milestone.createdBy.id,
      created_by_name: milestone.createdBy.fullName,
      createdAt: milestone.createdAt,
      updatedAt: milestone.updatedAt,
    };
  } catch (error) {
    console.error("Error creating case milestone:", error.message);
    throw error;
  }
};

// UPDATE a milestone (title, description, due_date only)
export const updateCaseMilestone = async (context) => {
  try {
    const { req } = context;
    const { milestoneId } = req.params;
    const organizationId = getOrganizationId(req.headers);

    const { title, description, due_date, status } = req.body || {};

    // Find milestone and verify organization scope
    const existing = await prisma.caseMilestone.findUnique({
      where: { id: milestoneId },
      select: {
        id: true,
        organizationId: true,
        status: true,
      },
    });

    if (!existing) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.organizationId !== organizationId) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    const updateData = {};

    if (title !== undefined) {
      updateData.title = title;
    }

    if (description !== undefined) {
      updateData.description = description || null;
    }

    if (due_date !== undefined) {
      updateData.dueDate = due_date ? new Date(due_date) : null;
    }

    if (status !== undefined) {
      if (existing.status === MilestoneStatus.completed || existing.status === "completed") {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Completed milestone status cannot be changed via PUT. Use the reopen endpoint.",
        };
      }
      updateData.status = status;
    }

    const milestone = await prisma.caseMilestone.update({
      where: { id: milestoneId },
      data: updateData,
      include: {
        completedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_UPDATE,
      resourceType: "CaseMilestone",
      resourceId: milestone.id,
      metadata: {
        caseId: milestone.caseId,
        updatedFields: Object.keys(updateData),
      },
    });

    return {
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      description: milestone.description,
      status: milestone.status,
      due_date: milestone.dueDate,
      completed_at: milestone.completedAt,
      completed_by: milestone.completedBy
        ? {
            id: milestone.completedBy.id,
            name: milestone.completedBy.fullName,
          }
        : null,
      sort_order: milestone.sortOrder,
    };
  } catch (error) {
    console.error("Error updating case milestone:", error.message);
    throw error;
  }
};
// DELETE a milestone (hard delete)
export const deleteCaseMilestone = async (context) => {
  try {
    const { req } = context;
    const { milestoneId } = req.params;
    const organizationId = getOrganizationId(req.headers);

    // Find milestone and verify org scope
    const existing = await prisma.caseMilestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, organizationId: true, caseId: true, title: true, sortOrder: true },
    });

    if (!existing) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.organizationId !== organizationId) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    const { caseId, sortOrder: deletedSortOrder } = existing;

    await prisma.caseMilestone.delete({
      where: { id: milestoneId },
    });

    // Auto-reorder remaining milestones for this case to eliminate gaps
    await prisma.caseMilestone.updateMany({
      where: {
        caseId,
        sortOrder: {
          gt: deletedSortOrder,
        },
      },
      data: {
        sortOrder: {
          decrement: 1,
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_DELETE,
      resourceType: "CaseMilestone",
      resourceId: milestoneId,
      metadata: {
        caseId: existing.caseId,
        title: existing.title,
      },
    });

    return;
  } catch (error) {
    console.error("Error deleting case milestone:", error.message);
    throw error;
  }
};

// COMPLETE a milestone
export const completeCaseMilestone = async (context) => {
  try {
    const { req } = context;
    const { milestoneId } = req.params;
    const userId = getUserId(req.headers);
    const organizationId = getOrganizationId(req.headers);

    // Find milestone and verify org scope
    const existing = await prisma.caseMilestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, organizationId: true, status: true },
    });

    if (!existing) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.organizationId !== organizationId) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.status === "completed") {
      const error = new Error("Milestone is already completed");
      error.status = 400;
      throw error;
    }

    const milestone = await prisma.caseMilestone.update({
      where: { id: milestoneId },
      data: {
        status: "completed",
        completedAt: new Date(),
        completedById: userId,
      },
      include: {
        completedBy: {
          select: { id: true, fullName: true },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_COMPLETE,
      resourceType: "CaseMilestone",
      resourceId: milestone.id,
      metadata: {
        caseId: milestone.caseId,
        title: milestone.title,
      },
    });

    return {
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      status: milestone.status,
      completed_at: milestone.completedAt,
      completed_by: milestone.completedBy.id,
      completed_by_name: milestone.completedBy.fullName,
      sort_order: milestone.sortOrder,
    };
  } catch (error) {
    console.error("Error completing case milestone:", error.message);
    throw error;
  }
};

// REOPEN a milestone
export const reopenCaseMilestone = async (context) => {
  try {
    const { req } = context;
    const { milestoneId } = req.params;
    const organizationId = getOrganizationId(req.headers);

    // Find milestone and verify org scope
    const existing = await prisma.caseMilestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, organizationId: true, status: true },
    });

    if (!existing) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.organizationId !== organizationId) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    if (existing.status !== "completed") {
      const error = new Error("Only completed milestones can be reopened");
      error.status = 400;
      throw error;
    }

    const milestone = await prisma.caseMilestone.update({
      where: { id: milestoneId },
      data: {
        status: "pending",
        completedAt: null,
        completedById: null,
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_REOPEN,
      resourceType: "CaseMilestone",
      resourceId: milestone.id,
      metadata: {
        caseId: milestone.caseId,
        title: milestone.title,
      },
    });

    return {
      id: milestone.id,
      case_id: milestone.caseId,
      milestone_number: milestone.milestoneNumber,
      title: milestone.title,
      status: milestone.status,
      completed_at: milestone.completedAt,
      completed_by: null,
      sort_order: milestone.sortOrder,
    };
  } catch (error) {
    console.error("Error reopening case milestone:", error.message);
    throw error;
  }
};

// REORDER single milestone
export const reorderCaseMilestones = async (context) => {
  try {
    const { req } = context;
    const { milestoneId } = req.params;
    const organizationId = getOrganizationId(req.headers);

    const { sort_order: requestedSortOrder } = req.body || {};
    if (
      requestedSortOrder === undefined ||
      !Number.isInteger(Number(requestedSortOrder))
    ) {
      const error = new Error("sort_order must be a valid integer");
      error.status = 400;
      throw error;
    }

    const requestedOrder = Number(requestedSortOrder);

    if (requestedOrder < 1) {
      const error = new Error("sort_order must be at least 1");
      error.status = 400;
      throw error;
    }

    const existing = await prisma.caseMilestone.findFirst({
      where: {
        id: milestoneId,
        organizationId,
      },
      select: {
        id: true,
        caseId: true,
        sortOrder: true,
        milestoneNumber: true,
      },
    });

    if (!existing) {
      const error = new Error("Milestone not found");
      error.status = 404;
      throw error;
    }

    const { caseId, sortOrder: oldSortOrder } = existing;

    // Get total milestone count for this case
    const totalMilestones = await prisma.caseMilestone.count({
      where: {
        caseId,
      },
    });

    // Reject position outside available range
    if (requestedOrder > totalMilestones) {
      const error = new Error(
        `sort_order must be between 1 and ${totalMilestones}`,
      );
      error.status = 400;
      throw error;
    }

    const newSortOrder = requestedOrder;

    // Nothing to reorder
    if (oldSortOrder === newSortOrder) {
      const updatedMilestone = await prisma.caseMilestone.findUnique({
        where: {
          id: milestoneId,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
          completedBy: {
            select: {
              id: true,
              fullName: true,
            },
          },
        },
      });

      return {
        id: updatedMilestone.id,
        case_id: updatedMilestone.caseId,
        milestone_number: updatedMilestone.milestoneNumber,
        title: updatedMilestone.title,
        description: updatedMilestone.description,
        status: updatedMilestone.status,
        due_date: updatedMilestone.dueDate,
        completed_at: updatedMilestone.completedAt,
        completed_by: updatedMilestone.completedBy
          ? {
              id: updatedMilestone.completedBy.id,
              name: updatedMilestone.completedBy.fullName,
            }
          : null,
        sort_order: updatedMilestone.sortOrder,
        created_by: updatedMilestone.createdBy
          ? {
              id: updatedMilestone.createdBy.id,
              name: updatedMilestone.createdBy.fullName,
            }
          : null,
        created_at: updatedMilestone.createdAt,
        updated_at: updatedMilestone.updatedAt,
      };
    }

    // Reorder inside transaction
    await prisma.$transaction(async (tx) => {
      if (newSortOrder < oldSortOrder) {
        // Moving UP
        // Example: 4 -> 2
        // 2,3 become 3,4
        await tx.caseMilestone.updateMany({
          where: {
            caseId,
            sortOrder: {
              gte: newSortOrder,
              lt: oldSortOrder,
            },
          },
          data: {
            sortOrder: {
              increment: 1,
            },
          },
        });
      } else {
        // Moving DOWN
        // Example: 2 -> 4
        // 3,4 become 2,3
        await tx.caseMilestone.updateMany({
          where: {
            caseId,
            sortOrder: {
              gt: oldSortOrder,
              lte: newSortOrder,
            },
          },
          data: {
            sortOrder: {
              decrement: 1,
            },
          },
        });
      }

      // Update target milestone
      await tx.caseMilestone.update({
        where: {
          id: milestoneId,
        },
        data: {
          sortOrder: newSortOrder,
        },
      });
    });

    // Fetch updated milestone
    const updatedMilestone = await prisma.caseMilestone.findUnique({
      where: {
        id: milestoneId,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        completedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    // Audit log
    await createAuditLog(context, {
      action: AUDIT_ACTIONS.CASE_MILESTONE_REORDER,
      resourceType: "CaseMilestone",
      resourceId: milestoneId,
      metadata: {
        caseId,
        oldSortOrder,
        newSortOrder,
      },
    });

    return {
      id: updatedMilestone.id,
      case_id: updatedMilestone.caseId,
      milestone_number: updatedMilestone.milestoneNumber,
      title: updatedMilestone.title,
      description: updatedMilestone.description,
      status: updatedMilestone.status,
      due_date: updatedMilestone.dueDate,
      completed_at: updatedMilestone.completedAt,
      completed_by: updatedMilestone.completedBy
        ? {
            id: updatedMilestone.completedBy.id,
            name: updatedMilestone.completedBy.fullName,
          }
        : null,
      sort_order: updatedMilestone.sortOrder,
      created_by: updatedMilestone.createdBy
        ? {
            id: updatedMilestone.createdBy.id,
            name: updatedMilestone.createdBy.fullName,
          }
        : null,
      created_at: updatedMilestone.createdAt,
      updated_at: updatedMilestone.updatedAt,
    };
  } catch (error) {
    console.error("Error reordering case milestone:", error.message);
    throw error;
  }
};

/**
 * Get comprehensive Case Report with dynamic section selection.
 * Enforces organization isolation and client role restrictions.
 */
export const getCaseReport = async (context) => {
  const { req } = context;
  const { id: caseId } = req.params;
  const { sections: rawSections } = req.query || {};

  try {
    const organizationId = await getOrganizationId(req.headers);
    const currentUserId = await getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    // Role-based scoping check
    const currentUser = await prisma.user.findUnique({
      where: { id: currentUserId },
      include: {
        roleUsers: {
          where: { deletedAt: null },
          include: { role: true },
        },
      },
    });

    const roleSlugs =
      currentUser?.roleUsers?.map((ru) => ru.role?.slug).filter(Boolean) || [];
    const isClient = roleSlugs.includes("client");

    // Fetch primary case with tenant and client isolation
    const caseRecord = await prisma.case.findFirst({
      where: {
        id: caseId,
        organizationId,
        deletedAt: null,
        ...(isClient ? { clientId: currentUserId } : {}),
      },
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
        assignedToUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        closedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!caseRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    // Determine requested sections
    const allSupportedSections = [
      "documents",
      "document_versions",
      "notes",
      "tasks",
      "task_notes",
      "status_history",
      "case_history",
      "hearings",
      "milestones",
      "members",
      "time_entries",
      "appointments",
    ];

    let selectedSections = new Set();
    if (
      !rawSections ||
      rawSections.trim() === "" ||
      rawSections.toLowerCase() === "all" ||
      rawSections.toLowerCase().includes("all")
    ) {
      selectedSections = new Set(allSupportedSections);
    } else {
      rawSections
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .forEach((s) => {
          if (allSupportedSections.includes(s)) {
            selectedSections.add(s);
          }
        });
    }

    // Format core case information
    const formattedCase = {
      id: caseRecord.id,
      title: caseRecord.title,
      case_number: caseRecord.caseNumber,
      description: caseRecord.description,
      case_type: caseRecord.caseType,
      case_category: caseRecord.caseCategory,
      priority: caseRecord.priority,
      status: caseRecord.status,
      court_name: caseRecord.courtName,
      court_number: caseRecord.courtNumber,
      judge_name: caseRecord.judgeName,
      filing_date: caseRecord.filingDate,
      next_hearing_date: caseRecord.nextHearingDate,
      closed_date: caseRecord.closedDate,
      remarks: caseRecord.remarks,
      case_value: caseRecord.caseValue,
      opposite_party_name: caseRecord.oppositePartyName,
      opposite_party_advocate: caseRecord.oppositePartyAdvocate,
      organization_id: caseRecord.organizationId,
      client_id: caseRecord.clientId,
      client_name: caseRecord.client?.fullName || null,
      client_email: caseRecord.client?.email || null,
      client_phone: caseRecord.client?.phone || null,
      assigned_to: caseRecord.assignedTo,
      assigned_to_name: caseRecord.assignedToUser?.fullName || null,
      assigned_to_email: caseRecord.assignedToUser?.email || null,
      created_by_id: caseRecord.createdById,
      created_by: caseRecord.createdBy?.fullName || null,
      closed_by_id: caseRecord.closedById || null,
      closed_by_name: caseRecord.closedBy?.fullName || null,
      archived_at: caseRecord.archivedAt,
      created_at: caseRecord.createdAt,
      updated_at: caseRecord.updatedAt,
      deleted_at: caseRecord.deletedAt,
    };

    // Parallel fetch for requested sections
    const [
      documentsRaw,
      documentVersionsRaw,
      notesRaw,
      tasksRaw,
      taskNotesRaw,
      statusHistoryRaw,
      caseHistoryRaw,
      hearingsRaw,
      milestonesRaw,
      membersRaw,
      timeEntriesRaw,
      appointmentsRaw,
    ] = await Promise.all([
      // 1. Documents
      selectedSections.has("documents")
        ? prisma.caseDocument.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
              ...(isClient ? { isConfidential: false } : {}),
            },
            orderBy: { createdAt: "desc" },
            include: {
              uploadedBy: { select: { id: true, fullName: true } },
              _count: { select: { versions: true } },
            },
          })
        : Promise.resolve(null),

      // 2. Document Versions
      selectedSections.has("document_versions")
        ? prisma.documentVersion.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
              ...(isClient ? { isConfidential: false } : {}),
            },
            orderBy: [{ documentId: "asc" }, { versionNumber: "desc" }],
            include: {
              document: { select: { id: true, name: true } },
              uploadedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 3. Case Notes
      selectedSections.has("notes")
        ? prisma.caseNote.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
              ...(isClient ? { isPrivate: false } : {}),
            },
            orderBy: { createdAt: "desc" },
            include: {
              createdBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 4. Tasks
      selectedSections.has("tasks")
        ? prisma.task.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
              ...(isClient ? { isPrivate: false } : {}),
            },
            orderBy: { createdAt: "desc" },
            include: {
              category: { select: { id: true, name: true, slug: true } },
              assignedTo: { select: { id: true, fullName: true, email: true } },
              assignedBy: { select: { id: true, fullName: true } },
              createdBy: { select: { id: true, fullName: true } },
              checklist: {
                select: { id: true, title: true, isCompleted: true },
              },
              _count: {
                select: {
                  checklist: true,
                  comments: true,
                  notes: true,
                  timeEntries: true,
                },
              },
            },
          })
        : Promise.resolve(null),

      // 5. Task Notes
      selectedSections.has("task_notes")
        ? prisma.taskNote.findMany({
            where: {
              task: {
                caseId: caseRecord.id,
                organizationId,
                deletedAt: null,
                ...(isClient ? { isPrivate: false } : {}),
              },
              organizationId,
              deletedAt: null,
            },
            orderBy: { createdAt: "desc" },
            include: {
              task: { select: { id: true, title: true, taskNumber: true } },
              createdBy: { select: { id: true, fullName: true } },
              attachments: true,
            },
          })
        : Promise.resolve(null),

      // 6. Case Status History
      selectedSections.has("status_history")
        ? prisma.caseHistory.findMany({
            where: {
              caseId: caseRecord.id,
              OR: [
                { fieldName: "status" },
                { action: "status-updated" },
                { action: "case-status-updated" },
                { fieldName: { contains: "status", mode: "insensitive" } },
              ],
            },
            orderBy: { createdAt: "desc" },
            include: {
              changedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 7. Full Case History
      selectedSections.has("case_history")
        ? prisma.caseHistory.findMany({
            where: {
              caseId: caseRecord.id,
            },
            orderBy: { createdAt: "desc" },
            include: {
              changedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 8. Case Hearings
      selectedSections.has("hearings")
        ? prisma.caseHearing.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
            },
            orderBy: { hearingDate: "asc" },
            include: {
              createdBy: { select: { id: true, fullName: true } },
              updatedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 9. Case Milestones
      selectedSections.has("milestones")
        ? prisma.caseMilestone.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
            },
            orderBy: { sortOrder: "asc" },
            include: {
              createdBy: { select: { id: true, fullName: true } },
              completedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 10. Case Members
      selectedSections.has("members")
        ? prisma.caseMember.findMany({
            where: {
              caseId: caseRecord.id,
            },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  phone: true,
                },
              },
              role: { select: { id: true, name: true, slug: true } },
              assignedBy: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve(null),

      // 11. Time Entries
      selectedSections.has("time_entries")
        ? prisma.taskTimeEntry.findMany({
            where: {
              task: {
                organizationId,
                deletedAt: null,
                ...(isClient ? { isPrivate: false } : {}),
                OR: [
                  { caseId: caseRecord.id },
                  { parentTask: { caseId: caseRecord.id } },
                  { parentTask: { parentTask: { caseId: caseRecord.id } } },
                ],
              },
            },
            orderBy: { createdAt: "desc" },
            include: {
              task: { select: { id: true, title: true, taskNumber: true } },
              user: { select: { id: true, fullName: true, email: true } },
            },
          })
        : Promise.resolve(null),

      // 12. Appointment Requests
      selectedSections.has("appointments")
        ? prisma.appointmentRequest.findMany({
            where: {
              caseId: caseRecord.id,
              organizationId,
              deletedAt: null,
              ...(isClient ? { requestedById: currentUserId } : {}),
            },
            orderBy: { appointmentDate: "desc" },
            include: {
              requestedBy: {
                select: { id: true, fullName: true, email: true },
              },
              advocate: { select: { id: true, fullName: true, email: true } },
            },
          })
        : Promise.resolve(null),
    ]);

    // Data Transformations
    const transformedDocuments = documentsRaw
      ? documentsRaw.map((doc) => ({
          id: doc.id,
          case_id: doc.caseId,
          name: doc.name,
          original_name: doc.originalName,
          stored_name: doc.storedName,
          url: doc.url,
          view_url: getSecureDocumentUrl(doc.id, "view"),
          download_url: getSecureDocumentUrl(doc.id, "download"),
          document_type: doc.documentType,
          mime_type: doc.mimeType,
          file_size: doc.fileSize,
          folder_path: doc.folderPath,
          uploaded_by_id: doc.uploadedById,
          uploaded_by: doc.uploadedBy?.fullName || null,
          version_number: doc.versionNumber,
          version_count: doc._count?.versions || 0,
          is_confidential: doc.isConfidential,
          tags: doc.tags || [],
          expires_at: doc.expiresAt,
          created_at: doc.createdAt,
          updated_at: doc.updatedAt,
        }))
      : null;

    const transformedDocumentVersions = documentVersionsRaw
      ? documentVersionsRaw.map((ver) => ({
          id: ver.id,
          document_id: ver.documentId,
          document_name: ver.document?.name || null,
          case_id: ver.caseId,
          version_number: ver.versionNumber,
          name: ver.name,
          original_name: ver.originalName,
          stored_name: ver.storedName,
          url: ver.url,
          document_type: ver.documentType,
          mime_type: ver.mimeType,
          file_size: ver.fileSize,
          folder_path: ver.folderPath,
          uploaded_by_id: ver.uploadedById,
          uploaded_by: ver.uploadedBy?.fullName || null,
          is_confidential: ver.isConfidential,
          tags: ver.tags || [],
          change_note: ver.changeNote,
          expires_at: ver.expiresAt,
          created_at: ver.createdAt,
          updated_at: ver.updatedAt,
        }))
      : null;

    const transformedNotes = notesRaw
      ? notesRaw.map((note) => ({
          id: note.id,
          case_id: note.caseId,
          title: note.title,
          content: note.content,
          note_type: note.noteType,
          is_private: note.isPrivate,
          created_by_id: note.createdById,
          created_by: note.createdBy?.fullName || null,
          created_at: note.createdAt,
          updated_at: note.updatedAt,
        }))
      : null;

    const transformedTasks = tasksRaw
      ? tasksRaw.map((task) => ({
          id: task.id,
          task_number: task.taskNumber,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          progress: task.progress,
          category_id: task.categoryId,
          category: task.category?.name || null,
          category_slug: task.category?.slug || null,
          assigned_to_id: task.assignedTo?.id || null,
          assigned_to: task.assignedTo?.fullName || null,
          assigned_to_email: task.assignedTo?.email || null,
          assigned_by_id: task.assignedBy?.id || null,
          assigned_by: task.assignedBy?.fullName || null,
          created_by_id: task.createdBy?.id || null,
          created_by: task.createdBy?.fullName || null,
          start_date: task.startDate,
          due_date: task.dueDate,
          completed_at: task.completedAt,
          estimated_hours: task.estimatedHours,
          actual_hours: task.actualHours,
          billable: task.billable,
          hourly_rate: task.hourlyRate,
          estimated_cost: task.estimatedCost,
          actual_cost: task.actualCost,
          stage: task.stage,
          is_private: task.isPrivate,
          checklist: task.checklist || [],
          total_checklist_items: task._count?.checklist || 0,
          completed_checklist_items:
            task.checklist?.filter((c) => c.isCompleted).length || 0,
          total_comments: task._count?.comments || 0,
          total_notes: task._count?.notes || 0,
          total_time_entries: task._count?.timeEntries || 0,
          created_at: task.createdAt,
          updated_at: task.updatedAt,
        }))
      : null;

    const transformedTaskNotes = taskNotesRaw
      ? taskNotesRaw.map((tn) => ({
          id: tn.id,
          task_id: tn.taskId,
          task_title: tn.task?.title || null,
          task_number: tn.task?.taskNumber || null,
          title: tn.title,
          content: tn.content,
          created_by_id: tn.createdById,
          created_by: tn.createdBy?.fullName || null,
          attachments:
            tn.attachments?.map((a) => ({
              id: a.id,
              file_name: a.fileName,
              original_name: a.originalName,
              stored_name: a.storedName,
              url: a.url,
              mime_type: a.mimeType,
              file_size: a.fileSize,
              created_at: a.createdAt,
            })) || [],
          created_at: tn.createdAt,
          updated_at: tn.updatedAt,
        }))
      : null;

    const transformedStatusHistory = statusHistoryRaw
      ? statusHistoryRaw.map((sh) => ({
          id: sh.id,
          case_id: sh.caseId,
          action: sh.action,
          field_name: sh.fieldName,
          old_value: sh.oldValue,
          new_value: sh.newValue,
          remarks: sh.remarks,
          changed_by_id: sh.changedById,
          changed_by: sh.changedBy?.fullName || null,
          created_at: sh.createdAt,
        }))
      : null;

    const transformedCaseHistory = caseHistoryRaw
      ? caseHistoryRaw.map((ch) => ({
          id: ch.id,
          case_id: ch.caseId,
          action: ch.action,
          field_name: ch.fieldName,
          old_value: ch.oldValue,
          new_value: ch.newValue,
          remarks: ch.remarks,
          changed_by_id: ch.changedById,
          changed_by: ch.changedBy?.fullName || null,
          created_at: ch.createdAt,
        }))
      : null;

    const transformedHearings = hearingsRaw
      ? hearingsRaw.map((h) => ({
          id: h.id,
          case_id: h.caseId,
          hearing_number: h.hearingNumber,
          hearing_date: h.hearingDate,
          hearing_time: h.hearingTime,
          status: h.status,
          hearing_type: h.hearingType,
          court_name: h.courtName,
          court_number: h.courtNumber,
          court_room: h.courtRoom,
          judge_name: h.judgeName,
          bench_name: h.benchName,
          purpose: h.purpose,
          agenda: h.agenda,
          description: h.description,
          outcome: h.outcome,
          order_details: h.orderDetails,
          adjournment_reason: h.adjournmentReason,
          next_hearing_date: h.nextHearingDate,
          reminder_at: h.reminderAt,
          reminder_sent: h.reminderSent,
          notes: h.notes,
          created_by_id: h.createdById,
          created_by: h.createdBy?.fullName || null,
          updated_by_id: h.updatedById,
          updated_by: h.updatedBy?.fullName || null,
          created_at: h.createdAt,
          updated_at: h.updatedAt,
        }))
      : null;

    const transformedMilestones = milestonesRaw
      ? milestonesRaw.map((m) => ({
          id: m.id,
          case_id: m.caseId,
          milestone_number: m.milestoneNumber,
          title: m.title,
          description: m.description,
          status: m.status,
          due_date: m.dueDate,
          completed_at: m.completedAt,
          completed_by_id: m.completedById,
          completed_by: m.completedBy?.fullName || null,
          sort_order: m.sortOrder,
          created_by_id: m.createdById,
          created_by: m.createdBy?.fullName || null,
          created_at: m.createdAt,
          updated_at: m.updatedAt,
        }))
      : null;

    const transformedMembers = membersRaw
      ? membersRaw.map((mem) => ({
          id: mem.id,
          case_id: mem.caseId,
          user_id: mem.userId,
          full_name: mem.user?.fullName || null,
          email: mem.user?.email || null,
          phone_number: mem.user?.phone || null,
          role_id: mem.roleId,
          role_name: mem.role?.name || null,
          role_slug: mem.role?.slug || null,
          assigned_by_id: mem.assignedById,
          assigned_by: mem.assignedBy?.fullName || null,
          created_at: mem.createdAt,
          updated_at: mem.updatedAt,
        }))
      : null;

    const transformedTimeEntries = timeEntriesRaw
      ? timeEntriesRaw.map((te) => ({
          id: te.id,
          case_id: caseRecord.id,
          task_id: te.taskId,
          task_title: te.task?.title || null,
          task_number: te.task?.taskNumber || null,
          user_id: te.userId,
          user_name: te.user?.fullName || null,
          user_email: te.user?.email || null,
          start_time: te.startTime,
          end_time: te.endTime,
          duration: te.duration,
          description: te.description,
          billable: te.billable,
          created_at: te.createdAt,
          updated_at: te.updatedAt,
        }))
      : null;

    const transformedAppointments = appointmentsRaw
      ? appointmentsRaw.map((app) => ({
          id: app.id,
          case_id: app.caseId,
          appointment_number: app.appointmentNumber,
          title: app.title,
          description: app.description,
          appointment_date: app.appointmentDate,
          start_time: app.startTime,
          end_time: app.endTime,
          status: app.status,
          appointment_type: app.appointmentType,
          meeting_link: app.meetingLink,
          location: app.location,
          requested_by_id: app.requestedById,
          requested_by: app.requestedBy?.fullName || null,
          requested_by_email: app.requestedBy?.email || null,
          advocate_id: app.advocateId,
          advocate_name: app.advocate?.fullName || null,
          advocate_email: app.advocate?.email || null,
          created_at: app.createdAt,
          updated_at: app.updatedAt,
        }))
      : null;

    // Summary calculation
    const summary = {};
    if (transformedDocuments) {
      summary.total_documents = transformedDocuments.length;
    }
    if (transformedDocumentVersions) {
      summary.total_document_versions = transformedDocumentVersions.length;
    }
    if (transformedHearings) {
      summary.total_hearings = transformedHearings.length;
      summary.upcoming_hearings = transformedHearings.filter(
        (h) => h.hearing_date && new Date(h.hearing_date) >= new Date(),
      ).length;
    }
    if (transformedTasks) {
      summary.total_tasks = transformedTasks.length;
      summary.completed_tasks = transformedTasks.filter(
        (t) => t.status === "completed",
      ).length;
      summary.pending_tasks = transformedTasks.filter(
        (t) => t.status !== "completed",
      ).length;
    }
    if (transformedTaskNotes) {
      summary.total_task_notes = transformedTaskNotes.length;
    }
    if (transformedNotes) {
      summary.total_notes = transformedNotes.length;
    }
    if (transformedMilestones) {
      summary.total_milestones = transformedMilestones.length;
      summary.completed_milestones = transformedMilestones.filter(
        (m) => m.status === "completed",
      ).length;
      summary.pending_milestones = transformedMilestones.filter(
        (m) => m.status !== "completed",
      ).length;
    }
    if (transformedMembers) {
      summary.total_members = transformedMembers.length;
    }
    if (transformedTimeEntries) {
      summary.total_time_entries = transformedTimeEntries.length;
      summary.total_time_spent_minutes = transformedTimeEntries.reduce(
        (acc, curr) => acc + (Number(curr.duration) || 0),
        0,
      );
    }
    if (transformedAppointments) {
      summary.total_appointments = transformedAppointments.length;
    }
    if (transformedStatusHistory) {
      summary.total_status_changes = transformedStatusHistory.length;
    }
    if (transformedCaseHistory) {
      summary.total_history_events = transformedCaseHistory.length;
    }

    // Assemble dynamic report response
    const reportData = {
      case: formattedCase,
      summary,
    };

    if (selectedSections.has("documents")) {
      reportData.documents = transformedDocuments || [];
    }
    if (selectedSections.has("document_versions")) {
      reportData.document_versions = transformedDocumentVersions || [];
    }
    if (selectedSections.has("notes")) {
      reportData.notes = transformedNotes || [];
    }
    if (selectedSections.has("tasks")) {
      reportData.tasks = transformedTasks || [];
    }
    if (selectedSections.has("task_notes")) {
      reportData.task_notes = transformedTaskNotes || [];
    }
    if (selectedSections.has("status_history")) {
      reportData.status_history = transformedStatusHistory || [];
    }
    if (selectedSections.has("case_history")) {
      reportData.case_history = transformedCaseHistory || [];
    }
    if (selectedSections.has("hearings")) {
      reportData.hearings = transformedHearings || [];
    }
    if (selectedSections.has("milestones")) {
      reportData.milestones = transformedMilestones || [];
    }
    if (selectedSections.has("members")) {
      reportData.members = transformedMembers || [];
    }
    if (selectedSections.has("time_entries")) {
      reportData.time_entries = transformedTimeEntries || [];
    }
    if (selectedSections.has("appointments")) {
      reportData.appointments = transformedAppointments || [];
    }

    // Audit log for report generation
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.CASE_REPORT_VIEW || "case-report-view",
      resourceType: "case-report",
      resourceId: caseRecord.id,
      metadata: {
        caseNumber: caseRecord.caseNumber,
        title: caseRecord.title,
        sections: Array.from(selectedSections),
      },
    });

    return reportData;
  } catch (error) {
    console.error("Error generating case report:", error.message || error);
    throw error;
  }
};

