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
import { storageService } from "../services/storageService.js";
import { getStorageConfigByOrgId } from "./storageRepository.js";
import { getSecureDocumentUrl } from "../utils/documentUrlHelper.js";

export const getAllArchived = async (context) => {
  const { req } = context;

  let { page, size, sort, sourceType } = req.query || {};
  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const sortFieldMap = {
      name: "name",
      source_type: "sourceType",
      document_type: "documentType",
      file_size: "fileSize",
      mime_type: "mimeType",
      original_name: "originalName",
      version_number: "versionNumber",
      uploaded_by: "uploadedById",
      trashed_by: "trashedById",
      organization_id: "organizationId",
      case_id: "caseId",
      client_id: "clientId",
      trashed_at: "trashedAt",
      created_at: "createdAt",
      createdAt: "createdAt",
      updated_at: "updatedAt",
      updatedAt: "updatedAt",
    };

    let orderBy = {
      trashedAt: "desc",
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
      trashedById: userId,
      organizationId,
    };

    if (sourceType) {
      where.sourceType = sourceType;
    }

    const total = await prisma.trashedDocument.count({
      where,
    });

    const records = await prisma.trashedDocument.findMany({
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
        trashedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });
    const documentIds = records
      .filter((r) => r.sourceType === "case_document")
      .map((r) => r.sourceId);

    let versionCountsMap = {};
    if (documentIds.length > 0) {
      const versionCounts = await prisma.trashedDocument.groupBy({
        by: ["documentId"],
        where: {
          documentId: { in: documentIds },
          sourceType: "version",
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
      params.set("sort", sort || "-trashed_at");

      if (sourceType) {
        params.set("sourceType", sourceType);
      }

      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      name: "NAME",
      original_name: "ORIGINAL NAME",
      stored_name: "STORED NAME",
      source_type: "SOURCE TYPE",
      source_id: "SOURCE ID",
      document_type: "DOCUMENT TYPE",
      mime_type: "MIME TYPE",
      file_size: "FILE SIZE",
      url: "URL",
      folder_path: "FOLDER PATH",
      case_id: "CASE ID",
      organization_id: "ORGANIZATION ID",
      client_id: "CLIENT ID",
      document_id: "DOCUMENT ID",
      version_number: "VERSION NUMBER",
      version_count: "VERSION COUNT",
      uploaded_by: "UPLOADED BY",
      trashed_by: "TRASHED BY",
      is_confidential: "IS CONFIDENTIAL",
      tags: "TAGS",
      expires_at: "EXPIRES AT",
      ocr_text: "OCR TEXT",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
      deleted_at: "DELETED AT",
      trashed_at: "TRASHED AT",
    };
    const items = records.map((item) => {
      const archivedVersionsCount = versionCountsMap[item.sourceId] || 0;
      const targetDocId =
        item.sourceType === "case_document"
          ? item.sourceId
          : item.documentId || item.id;
      const viewUrl = getSecureDocumentUrl(targetDocId, "view");
      const downloadUrl = getSecureDocumentUrl(targetDocId, "download");

      return {
        id: item.id,
        name: item.name,
        original_name: item.originalName,
        stored_name: item.storedName,
        source_type: item.sourceType,
        source_id: item.sourceId,
        document_type: item.documentType,
        mime_type: item.mimeType,
        file_size: item.fileSize,
        url: viewUrl,
        view_url: viewUrl,
        download_url: downloadUrl,
        folder_path: item.folderPath,
        case_id: item.caseId,
        organization_id: item.organizationId,
        client_id: item.clientId,
        document_id: item.documentId,
        version_number: item.versionNumber,
        version_count:
          item.sourceType === "version" ? 1 : 1 + archivedVersionsCount,
        uploaded_by: item.uploadedBy?.fullName ?? null,
        trashed_by: item.trashedBy?.fullName ?? null,
        is_confidential: item.isConfidential,
        tags: item.tags,
        expires_at: item.expiresAt,
        ocr_text: item.ocrText,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
        deleted_at: item.deletedAt,
        trashed_at: item.trashedAt,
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
      resourceType: "archived-document",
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
    console.error("Error getting trash:", error);
    throw error;
  }
};

export const getArchived = async (context) => {
  const { req } = context;
  try {
    const { id } = req.params;

    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const record = await prisma.trashedDocument.findFirst({
      where: {
        id,
        trashedById: userId,
        organizationId,
      },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        trashedBy: {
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
        message: "Archived document not found.",
      };
    }
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "archived-document",
      resourceId: record.id,
      metadata: { name: record.name, sourceType: record.sourceType },
    });

    const targetDocId =
      record.sourceType === "case_document"
        ? record.sourceId
        : record.documentId || record.id;
    const viewUrl = getSecureDocumentUrl(targetDocId, "view");
    const downloadUrl = getSecureDocumentUrl(targetDocId, "download");

    return {
      id: record.id,
      name: record.name,
      original_name: record.originalName,
      source_type: record.sourceType,
      source_id: record.sourceId,
      document_type: record.documentType,
      mime_type: record.mimeType,
      file_size: record.fileSize,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      folder_path: record.folderPath,
      case_id: record.caseId,
      organization_id: record.organizationId,
      document_id: record.documentId,
      version_number: record.versionNumber,
      uploaded_by: record.uploadedBy?.fullName ?? null,
      trashed_by: record.trashedBy?.fullName ?? null,
      is_confidential: record.isConfidential,
      tags: record.tags,
      expires_at: record.expiresAt,
      ocr_text: record.ocrText,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
      deleted_at: record.deletedAt,
      trashed_at: record.trashedAt,
    };
  } catch (error) {
    console.error("Error getting archived document:", error);
    throw error;
  }
};

export const deleteArchived = async (context) => {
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
    const existingTrashItem = await prisma.trashedDocument.findFirst({
      where: {
        id,
        organizationId,
        trashedById: userId,
      },
    });

    if (!existingTrashItem) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Archived item not found.",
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

    if (!isAdminOrSuperAdmin && existingTrashItem.trashedById !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only permanently delete items you trashed.",
      };
    }
    if (existingTrashItem.folderPath || existingTrashItem.url) {
      try {
        const storageConfig = await getStorageConfigByOrgId(organizationId);
        const filePath = existingTrashItem.folderPath
          ? `${existingTrashItem.folderPath}/${existingTrashItem.name}`
          : existingTrashItem.url;
        await storageService.delete(filePath, storageConfig);
      } catch (fileError) {
        console.error("Error deleting physical file:", fileError);
      }
    }

    await prisma.trashedDocument.delete({
      where: {
        id: existingTrashItem.id,
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TRASH_PERMANENT_DELETE,
      resourceType:
        existingTrashItem.sourceType === "document"
          ? "case-document"
          : "document-version",
      resourceId: existingTrashItem.id,
      metadata: {
        sourceType: existingTrashItem.sourceType,
        sourceId: existingTrashItem.sourceId,
        documentName: existingTrashItem.name,
        permanentlyDeleted: true,
      },
    });

    return;
  } catch (error) {
    console.error("Error permanently deleting Archived item:", error);
    throw error;
  }
};

export const restoreArchived = async (context) => {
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

    const trashItem = await prisma.trashedDocument.findFirst({
      where: {
        id,
        organizationId,
        trashedById: userId,
      },
    });

    if (!trashItem) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Trash item not found.",
      };
    }

    let restored;

    await prisma.$transaction(async (tx) => {
      if (trashItem.sourceType === "case_document") {
        const caseExists = await tx.case.findFirst({
          where: {
            id: trashItem.caseId,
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
            caseId: trashItem.caseId,
            organizationId: trashItem.organizationId,
            name: trashItem.name,
            storedName: trashItem.storedName,
            originalName: trashItem.originalName,
            url: trashItem.url,
            documentType: trashItem.documentType,
            mimeType: trashItem.mimeType,
            fileSize: trashItem.fileSize,
            folderPath: trashItem.folderPath,
            uploadedById: trashItem.uploadedById,
            versionNumber: trashItem.versionNumber ?? 1,
            isConfidential: trashItem.isConfidential,
            tags: trashItem.tags,
            expiresAt: trashItem.expiresAt,
            ocrText: trashItem.ocrText,
            createdAt: trashItem.createdAt,
            updatedAt: trashItem.updatedAt ?? new Date(),
            deletedAt: null,
          },
        });
      } else if (trashItem.sourceType === "version") {
        const parentDocument = await tx.caseDocument.findFirst({
          where: {
            id: trashItem.documentId,
            organizationId,
            deletedAt: null,
          },
        });

        if (!parentDocument) {
          throw {
            status: HTTP_BAD_REQUEST,
            message:
              "Cannot restore version because the parent document no longer exists.",
          };
        }

        restored = await tx.documentVersion.create({
          data: {
            documentId: parentDocument.id,
            versionNumber: trashItem.versionNumber || 1,
            name: trashItem.name,
            url: trashItem.url,
            originalName: trashItem.originalName,
            mimeType: trashItem.mimeType,
            fileSize: trashItem.fileSize,
            folderPath: trashItem.folderPath,
            uploadedById: trashItem.uploadedById || userId,
          },
        });
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: "Invalid trash item type.",
        };
      }

      await tx.trashedDocument.delete({
        where: {
          id: trashItem.id,
        },
      });
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TRASH_RESTORE,
      resourceType:
        trashItem.sourceType === "document"
          ? "case-document"
          : "document-version",
      resourceId: restored.id,
      metadata: {
        sourceType: trashItem.sourceType,
        sourceId: trashItem.sourceId,
        documentName: trashItem.name,
        restored: true,
      },
    });

    return;
  } catch (error) {
    console.error("Error restoring from trash:", error);
    throw error;
  }
};
