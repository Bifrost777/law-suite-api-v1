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
import { getStorageConfigByOrgId } from "./storageRepository.js";
import { storageService } from "../services/storageService.js";
import { getSecureDocumentUrl } from "../utils/documentUrlHelper.js";

export const getAllExpiredDocuments = async (context) => {
  const { req } = context;

  let { page, size, sort } = req.query || {};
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

    const sortFieldMap = {
      name: "name",
      document_type: "documentType",
      file_size: "fileSize",
      mime_type: "mimeType",
      original_name: "originalName",
      version_number: "versionNumber",
      uploaded_by: "uploadedById",
      organization_id: "organizationId",
      case_id: "caseId",
      expired_at: "expiredAt",
      expires_at: "expiresAt",
      created_at: "createdAt",
    };

    let orderBy = {
      expiredAt: "desc",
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
      organizationId,
    };

    const total = await prisma.expiredDocument.count({
      where,
    });

    const records = await prisma.expiredDocument.findMany({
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
    });

    const sourceIds = records.map((r) => r.sourceId);
    let versionCountsMap = {};
    if (sourceIds.length > 0) {
      const versionCounts = await prisma.documentVersion.groupBy({
        by: ["documentId"],
        where: {
          documentId: { in: sourceIds },
        },
        _count: {
          id: true,
        },
      });
      versionCountsMap = versionCounts.reduce((acc, curr) => {
        acc[curr.documentId] = curr._count.id;
        return acc;
      }, {});
    }

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-expired_at");

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      source_id: "SOURCE ID",
      name: "NAME",
      original_name: "ORIGINAL NAME",
      stored_name: "STORED NAME",
      document_type: "DOCUMENT TYPE",
      mime_type: "MIME TYPE",
      file_size: "FILE SIZE",
      url: "URL",
      folder_path: "FOLDER PATH",
      case_id: "CASE ID",
      organization_id: "ORGANIZATION ID",
      version_number: "VERSION NUMBER",
      version_count: "VERSION COUNT",
      uploaded_by: "UPLOADED BY",
      is_confidential: "IS CONFIDENTIAL",
      tags: "TAGS",
      expires_at: "EXPIRES AT",
      expired_at: "EXPIRED AT",
      purge_after_at: "PURGE AFTER AT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    const items = records.map((item) => {
      const versionCount = 1 + (versionCountsMap[item.sourceId] || 0);
      const targetDocId = item.sourceId || item.id;
      const viewUrl = getSecureDocumentUrl(targetDocId, "view");
      const downloadUrl = getSecureDocumentUrl(targetDocId, "download");

      return {
        id: item.id,
        source_id: item.sourceId,
        name: item.name,
        original_name: item.originalName,
        stored_name: item.storedName,
        document_type: item.documentType,
        mime_type: item.mimeType,
        file_size: item.fileSize,
        url: viewUrl,
        view_url: viewUrl,
        download_url: downloadUrl,
        folder_path: item.folderPath,
        case_id: item.caseId,
        organization_id: item.organizationId,
        version_number: item.versionNumber,
        version_count: item._count?.versions ?? 1,
        uploaded_by: item.uploadedBy?.fullName ?? null,
        is_confidential: item.isConfidential,
        tags: item.tags,
        expires_at: item.expiresAt,
        expired_at: item.expiredAt,
        purge_after_at: item.purgeAfterAt,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      };
    });

    if (!records.length) {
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

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "expired-document",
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
    console.error("Error getting expired documents:", error);
    throw error;
  }
};

export const getExpiredDocument = async (context) => {
  const { req } = context;
  try {
    const { id } = req.params;
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const record = await prisma.expiredDocument.findFirst({
      where: {
        id,
        organizationId,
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

    if (!record) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Expired document not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "expired-document",
      resourceId: record.id,
      metadata: { name: record.name, sourceId: record.sourceId },
    });

    const targetDocId = record.sourceId || record.id;
    const viewUrl = getSecureDocumentUrl(targetDocId, "view");
    const downloadUrl = getSecureDocumentUrl(targetDocId, "download");

    return {
      id: record.id,
      source_id: record.sourceId,
      name: record.name,
      original_name: record.originalName,
      stored_name: record.storedName,
      document_type: record.documentType,
      mime_type: record.mimeType,
      file_size: record.fileSize,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      folder_path: record.folderPath,
      case_id: record.caseId,
      organization_id: record.organizationId,
      version_number: record.versionNumber,
      uploaded_by: record.uploadedBy?.fullName ?? null,
      is_confidential: record.isConfidential,
      tags: record.tags,
      expires_at: record.expiresAt,
      expired_at: record.expiredAt,
      purge_after_at: record.purgeAfterAt,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    };
  } catch (error) {
    console.error("Error getting expired document:", error);
    throw error;
  }
};

export const restoreExpiredDocument = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { extend_days } = req.body;
  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const expiredItem = await prisma.expiredDocument.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!expiredItem) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Expired item not found.",
      };
    }

    let daysToExtend = extend_days;

    // AUTO-CALCULATE: If extend_days is not provided, calculate original duration in days
    if (!daysToExtend && expiredItem.expiresAt && expiredItem.createdAt) {
      const createdTime = new Date(expiredItem.createdAt).getTime();
      const expiresTime = new Date(expiredItem.expiresAt).getTime();

      const diffInTime = expiresTime - createdTime;

      daysToExtend = Math.ceil(diffInTime / (1000 * 60 * 60 * 24));
    }

    let newExpiresAt = null;
    if (daysToExtend && daysToExtend > 0) {
      newExpiresAt = new Date();
      newExpiresAt.setDate(newExpiresAt.getDate() + Number(daysToExtend));
    }

    let restored;

    await prisma.$transaction(async (tx) => {
      const caseExists = await tx.case.findFirst({
        where: {
          id: expiredItem.caseId,
          organizationId,
          deletedAt: null,
        },
      });

      if (!caseExists) {
        throw {
          status: HTTP_BAD_REQUEST,
          message:
            "Cannot restore document because the associated case no longer exists.",
        };
      }

      restored = await tx.caseDocument.create({
        data: {
          id: expiredItem.sourceId, // Reuses original document ID
          caseId: expiredItem.caseId,
          organizationId: expiredItem.organizationId,
          name: expiredItem.name,
          storedName: expiredItem.storedName,
          originalName: expiredItem.originalName,
          url: expiredItem.url,
          documentType: expiredItem.documentType,
          mimeType: expiredItem.mimeType,
          fileSize: expiredItem.fileSize,
          folderPath: expiredItem.folderPath,
          uploadedById: expiredItem.uploadedById,
          versionNumber: expiredItem.versionNumber ?? 1,
          isConfidential: expiredItem.isConfidential,
          tags: expiredItem.tags,
          expiresAt: newExpiresAt, // Auto-extended Expiration Date
          createdAt: expiredItem.createdAt,
          updatedAt: new Date(),
          deletedAt: null,
        },
      });

      await tx.expiredDocument.delete({
        where: {
          id: expiredItem.id,
        },
      });
    });

    // Create Audit Log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EXPIRED_RESTORE,
      resourceType: "case-document",
      resourceId: restored.id,
      metadata: {
        sourceId: expiredItem.sourceId,
        documentName: expiredItem.name,
        autoCalculatedDays: daysToExtend,
        newExpiresAt,
        restored: true,
      },
    });

    return {
      id: restored.id,
      caseId: restored.caseId,
      organizationId: restored.organizationId,
      name: restored.name,
      storedName: restored.storedName,
      originalName: restored.originalName,
      url: restored.url,
      documentType: restored.documentType,
      mimeType: restored.mimeType,
      fileSize: restored.fileSize,
      folderPath: restored.folderPath,
      uploadedById: restored.uploadedById,
      versionNumber: restored.versionNumber ?? 1,
      isConfidential: restored.isConfidential,
      tags: restored.tags,
      expiresAt: restored.expiresAt,
      createdAt: restored.createdAt,
      updatedAt: restored.updatedAt,
      deletedAt: restored.deletedAt,
    };
  } catch (error) {
    console.error("Error restoring from expired table:", error);
    throw error;
  }
};

export const deleteExpiredDocument = async (context) => {
  const { req } = context;
  const { id } = req.params;
  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const existingExpiredItem = await prisma.expiredDocument.findFirst({
      where: {
        id,
        organizationId,
      },
    });

    if (!existingExpiredItem) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Expired item not found.",
      };
    }

    const currentUser = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      include: {
        roleUsers: {
          where: {
            deletedAt: null,
          },
          include: {
            role: true,
          },
        },
      },
    });

    const roleSlugs =
      currentUser?.roleUsers
        ?.map((roleUser) => roleUser.role?.slug)
        .filter(Boolean) || [];

    const isAdminOrSuperAdmin = roleSlugs.some((slug) =>
      ["super-admin", "superadmin"].includes(slug),
    );

    if (!isAdminOrSuperAdmin && existingExpiredItem.uploadedById !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only permanently delete items you uploaded.",
      };
    }

    if (existingExpiredItem.folderPath || existingExpiredItem.url) {
      try {
        const storageConfig = await getStorageConfigByOrgId(organizationId);
        const filePath = existingExpiredItem.folderPath
          ? `${existingExpiredItem.folderPath}/${existingExpiredItem.storedName}`
          : existingExpiredItem.url;
        await storageService.delete(filePath, storageConfig);
      } catch (fileError) {
        console.error("Error deleting physical file:", fileError);
      }
    }

    // Delete DB record from ExpiredDocument
    await prisma.expiredDocument.delete({
      where: {
        id: existingExpiredItem.id,
      },
    });

    // Create Audit Log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EXPIRED_PERMANENT_DELETE,
      resourceType: "expired-case-document",
      resourceId: existingExpiredItem.id,
      metadata: {
        sourceId: existingExpiredItem.sourceId,
        documentName: existingExpiredItem.name,
        permanentlyDeleted: true,
      },
    });

    return;
  } catch (error) {
    console.error("Error permanently deleting Expired item:", error);
    throw error;
  }
};
