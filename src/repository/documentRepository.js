import prisma from "../config/prismaClient.js";
import fs from "fs";
import path from "path";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getRole, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";
import { storageService } from "../services/storageService.js";
import { getStorageConfigByOrgId } from "./storageRepository.js";
import { getExpiresInDays } from "../utils/dateUtils.js";
import { getOrganizationStorageConfig } from "../services/storageConfigService.js";
import { autoCleanupVersions } from "./caseRepository.js";
import { UPLOAD_BASE_DIRS, uploadFile } from "../utils/uploadHelper.js";
import {
  formatDocumentResponse,
  getSecureDocumentUrl,
  verifyDocumentAccess,
} from "../utils/documentUrlHelper.js";

export const getAllDocument = async (context) => {
  const { req } = context;
  let {
    page,
    size,
    sort,
    search,
    documentType,
    caseId,
    uploadedById,
    isConfidential,
  } = req.query || {};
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
      folder_path: "folderPath",
      uploaded_by_id: "uploadedById",
      version_number: "versionNumber",
      is_confidential: "isConfidential",
      tags: "tags",
      expires_at: "expiresAt",
      created_at: "createdAt",
      updated_at: "updatedAt",
      deleted_at: "deletedAt",
    };
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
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
    //  where clause
    const where = {
      organizationId,
      deletedAt: null,
    };

    if (documentType) where.documentType = documentType;
    if (caseId) where.caseId = caseId;
    if (uploadedById) where.uploadedById = uploadedById;
    if (isConfidential !== undefined)
      where.isConfidential = isConfidential === "true";

    // Search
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
          ocrText: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }
    // 6. Count first
    const total = await prisma.caseDocument.count({
      where,
    });

    // 7. Then fetch the page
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
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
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

      if (search?.trim()) params.set("search", search.trim());
      if (documentType) params.set("documentType", documentType);
      if (caseId) params.set("caseId", caseId);
      if (uploadedById) params.set("uploadedById", uploadedById);
      if (isConfidential !== undefined)
        params.set("isConfidential", isConfidential);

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
        message: "Documents not found.",
      };
    }

    const transformedAllDocuments = documents.map((document) => {
      const viewUrl = getSecureDocumentUrl(document.id, "view");
      const downloadUrl = getSecureDocumentUrl(document.id, "download");
      return {
        id: document.id,
        case_id: document.caseId,
        case_title: document.case?.title ?? null,
        case_number: document.case?.caseNumber ?? null,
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
        uploaded_by: document.uploadedBy?.fullName ?? null,
        version_number: document.versionNumber,
        version_count: document._count.versions ?? 1,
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
      resourceType: "document",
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
      items: transformedAllDocuments,
      columns,
    };
  } catch (error) {
    console.error("Error getting documents:", error);
    throw error;
  }
};

// const getScopedUserContext = async (req) => {
//   const organizationId = await getOrganizationId(req.headers);
//   const currentUserId = await getUserId(req.headers);

//   if (!organizationId) {
//     throw {
//       status: HTTP_FORBIDDEN,
//       message: "Super Admin cannot access organization-specific resources.",
//     };
//   }

//   const currentUser = await prisma.user.findUnique({
//     where: { id: currentUserId },
//     include: {
//       roleUsers: {
//         where: { deletedAt: null },
//         include: { role: true },
//       },
//     },
//   });

//   const roleSlugs =
//     currentUser?.roleUsers?.map((ru) => ru.role?.slug).filter(Boolean) || [];

//   return {
//     organizationId,
//     currentUserId,
//     isClient: roleSlugs.includes("client"),
//   };
// };

export const viewDocument = async (context, disposition) => {
  const { req } = context;
  const { id: docId } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const currentUserId = await getUserId(req.headers);
    const userRole = await getRole(req.headers);
    const isClient = userRole.includes("client");
    let targetDocument = await prisma.caseDocument.findFirst({
      where: {
        id: docId,
        organizationId,
        deletedAt: null,
      },
      include: {
        case: {
          select: {
            id: true,
            clientId: true,
            assignedTo: true,
            createdById: true,
          },
        },
      },
    });

    if (!targetDocument) {
      targetDocument = await prisma.documentVersion.findFirst({
        where: {
          id: docId,
          organizationId,
          deletedAt: null,
        },
        include: {
          case: {
            select: {
              id: true,
              clientId: true,
              assignedTo: true,
              createdById: true,
            },
          },
        },
      });
    }

    if (!targetDocument) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }

    const document = targetDocument;

    // Tiered Access Control check
    await verifyDocumentAccess(context, document);

    const uploadDir = process.env.UPLOAD_DIR || "./uploads";
    let filePath;
    if (document.folderPath && document.name) {
      filePath = path.resolve(
        uploadDir,
        document.folderPath,
        document.storedName,
      );
    } else if (document.url && !document.url.startsWith("http")) {
      filePath = path.resolve(uploadDir, document.url);
    } else {
      return {
        isExternal: true,
        externalUrl: document.url,
        filename: document.originalName || document.name,
        mimeType: document.mimeType || "application/octet-stream",
        fileSize: document.fileSize,
        disposition,
      };
    }
    if (!fs.existsSync(filePath)) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Physical file not found on server.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "document",
      resourceId: docId,
      metadata: {
        documentId: docId,
        viewedBy: currentUserId,
        disposition,
      },
    });

    return {
      isExternal: false,
      filePath,
      filename: document.originalName || document.name,
      mimeType: document.mimeType || "application/octet-stream",
      fileSize: document.fileSize,
      disposition,
    };
  } catch (error) {
    console.error("Error getting  document", error.message || error);
    throw error;
  }
};

export const getDocument = async (context) => {
  const { req } = context;
  const { id: docId } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const document = await prisma.caseDocument.findFirst({
      where: {
        id: docId,
        organizationId,
      },
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        _count: {
          select: {
            versions: true,
          },
        },
      },
    });
    if (!document) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }
    const viewUrl = getSecureDocumentUrl(document.id, "view");
    const downloadUrl = getSecureDocumentUrl(document.id, "download");

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VIEW,
      resourceType: "document",
      resourceId: document.id,
      metadata: { documentName: document.name },
    });
    return {
      id: document.id,
      case_id: document.caseId,
      case_title: document.case?.title ?? null,
      case_number: document.case?.caseNumber ?? null,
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
      uploaded_by: document.uploadedBy?.fullName ?? null,
      version_number: document.versionNumber,
      version_count: document._count.versions,
      is_confidential: document.isConfidential,
      tags: document.tags,
      expires_at: getExpiresInDays(document.expiresAt),
      created_at: document.createdAt,
      updated_at: document.updatedAt,
      deleted_at: document.deletedAt,
    };
  } catch (error) {
    console.error("Error getting case document:", error.message || error);
    throw error;
  }
};
export const updateDocument = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { name, document_type, is_confidential, tags } = req.body || {};
  const userId = await getUserId(req.headers);
  const organizationId = await getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const existingDocument = await prisma.caseDocument.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingDocument) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }

    let updateData = {};
    if (name !== undefined) updateData.name = name;
    if (document_type !== undefined) updateData.documentType = document_type;
    if (is_confidential !== undefined)
      updateData.isConfidential = is_confidential;
    if (tags !== undefined) updateData.tags = tags;

    // Update document
    const document = await prisma.caseDocument.update({
      where: {
        id,
      },
      data: updateData,
      include: {
        uploadedBy: {
          select: {
            id: true,
            fullName: true,
          },
        },
        case: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        _count: {
          select: {
            versions: true,
          },
        },
      },
    });

    // Audit Log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_UPDATE,
      resourceType: "case-document",
      resourceId: document.id,
      metadata: {
        documentId: document.id,
        caseId: document.caseId,
        documentName: document.name,
        documentType: document.documentType,
        versionNumber: document.versionNumber,
      },
    });

    const viewUrl = getSecureDocumentUrl(document.id, "view");
    const downloadUrl = getSecureDocumentUrl(document.id, "download");

    return {
      id: document.id,
      case_id: document.caseId,
      case_title: document.case?.title ?? null,
      case_number: document.case?.caseNumber ?? null,
      organization_id: document.organizationId,
      name: document.name,
      original_name: document.originalName,
      stored_name: document.storedName,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      document_type: document.documentType,
      mime_type: document.mimeType,
      file_size: document.fileSize,
      folder_path: document.folderPath,
      uploaded_by_id: document.uploadedById,
      uploaded_by: document.uploadedBy.fullName,
      version_number: document.versionNumber,
      version_count: document._count.versions,
      is_confidential: document.isConfidential,
      tags: document.tags,
      expires_at: getExpiresInDays(document.expiresAt),
      created_at: document.createdAt,
      updated_at: document.updatedAt,
      deleted_at: document.deletedAt,
    };
  } catch (error) {
    console.error("Error updating case document:", error.message || error);
    throw error;
  }
};
export const deleteDocument = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const userId = await getUserId(req.headers);
  const organizationId = await getOrganizationId(req.headers);

  try {
    // Validate Organization
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Find Document
    const existingDocument = await prisma.caseDocument.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    // Validate Document
    if (!existingDocument) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }

    // Validate User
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

    const isAdmin =
      roleSlugs.includes("admin") ||
      roleSlugs.includes("super-admin") ||
      roleSlugs.includes("superadmin");

    // Permission Check
    if (!isAdmin && existingDocument.uploadedById !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only delete documents you uploaded.",
      };
    }

    // Move document to Trash & Delete from CaseDocument
    await prisma.$transaction(async (tx) => {
      await tx.trashedDocument.create({
        data: {
          caseId: existingDocument.caseId,
          organizationId: existingDocument.organizationId,
          name: existingDocument.name,
          storedName: existingDocument.storedName,
          originalName: existingDocument.originalName,
          url: existingDocument.url,
          documentType: existingDocument.documentType,
          documentId: existingDocument.id,
          mimeType: existingDocument.mimeType,
          fileSize: existingDocument.fileSize,
          folderPath: existingDocument.folderPath,
          uploadedById: existingDocument.uploadedById,
          versionNumber: existingDocument.versionNumber,
          isConfidential: existingDocument.isConfidential,
          tags: existingDocument.tags,
          expiresAt: existingDocument.expiresAt,
          ocrText: existingDocument.ocrText,
          createdAt: existingDocument.createdAt,
          updatedAt: existingDocument.updatedAt,
          uploadedById: existingDocument.uploadedById,
          deletedAt: new Date(),
          trashedById: userId,
          sourceType: "case_document",
          sourceId: existingDocument.id,
        },
      });

      // Delete Active Document
      // (DocumentVersion records will cascade if configured)
      await tx.caseDocument.delete({
        where: {
          id,
        },
      });
    });
    // Audit Log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_DELETE,
      resourceType: "document",
      resourceId: existingDocument.id,
      metadata: {
        caseId: existingDocument.caseId,
        documentId: existingDocument.id,
        documentName: existingDocument.name,
        movedToTrash: true,
      },
    });

    return;
  } catch (error) {
    console.error("Error deleting case document:", error.message || error);
    throw error;
  }
};
export const createDocumentVersion = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { change_note } = req.body || {};
  try {
    const uploadedFile = req.file;
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const existingDocument = await prisma.caseDocument.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!existingDocument) {
      throw { status: HTTP_NOT_FOUND, message: "Document not found." };
    }
    const storageConfig = await getOrganizationStorageConfig(organizationId);
    await prisma.documentVersion.create({
      data: {
        documentId: existingDocument.id,
        organizationId: existingDocument.organizationId,
        caseId: existingDocument.caseId,
        versionNumber: existingDocument.versionNumber,
        name: existingDocument.name,
        storedName: existingDocument.storedName,
        originalName: existingDocument.originalName,
        url: existingDocument.url,
        documentType: existingDocument.documentType,
        mimeType: existingDocument.mimeType,
        fileSize: existingDocument.fileSize,
        folderPath: existingDocument.folderPath,
        uploadedById: existingDocument.uploadedById,
        isConfidential: existingDocument.isConfidential,
        tags: existingDocument.tags,
        expiresAt: existingDocument.expiresAt,
        ocrText: existingDocument.ocrText,
        changeNote: change_note ?? null,
      },
    });
    const uploadResult = await uploadFile({
      file: uploadedFile,
      organizationId,
      storageConfig,
      baseDir: UPLOAD_BASE_DIRS.PRIVATE,
      finalDir: existingDocument.caseId,
    });
    const updatedDocument = await prisma.caseDocument.update({
      where: { id },
      data: {
        name: uploadResult.originalName,
        originalName: uploadResult.originalName,
        storedName: uploadResult.filename,
        url: uploadResult.url,
        folderPath: uploadResult.folderPath,
        fileSize: uploadResult.fileSize,
        mimeType: uploadResult.mimeType,
        versionNumber: { increment: 1 },
        uploadedById: userId || existingDocument.uploadedById,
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
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VERSION_CREATE,
      resourceType: "document-version",
      resourceId: updatedDocument.id,
      metadata: {
        documentId: updatedDocument.id,
        versionNumber: updatedDocument.versionNumber,
        changeNote: change_note ?? null,
      },
    });

    const viewUrl = getSecureDocumentUrl(updatedDocument.id, "view");
    const downloadUrl = getSecureDocumentUrl(updatedDocument.id, "download");

    return {
      id: updatedDocument.id,
      organization_id: updatedDocument.organizationId,
      case_id: updatedDocument.caseId,
      version_number: updatedDocument.versionNumber,
      name: updatedDocument.name,
      original_name: updatedDocument.originalName,
      stored_name: updatedDocument.storedName,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      document_type: updatedDocument.documentType,
      mime_type: updatedDocument.mimeType,
      file_size: updatedDocument.fileSize,
      folder_path: updatedDocument.folderPath,
      uploaded_by_id: updatedDocument.uploadedById,
      uploaded_by_name: updatedDocument.uploadedBy?.fullName ?? null,
      is_confidential: updatedDocument.isConfidential,
      tags: updatedDocument.tags,
      expires_at: getExpiresInDays(updatedDocument.expiresAt),
      ocr_text: updatedDocument.ocrText,
      created_at: updatedDocument.createdAt,
      updated_at: updatedDocument.updatedAt,
      deleted_at: updatedDocument.deletedAt,
    };
  } catch (error) {
    console.error("Error create document versions:", error);
    throw error;
  }
};
export const getDocumentsVersions = async (context) => {
  const { req } = context;
  const { id } = req.params;
  try {
    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      document_id: "documentId",
      version_number: "versionNumber",
      name: "name",
      url: "url",
      file_size: "fileSize",
      mime_type: "mimeType",
      original_name: "originalName",
      folder_path: "folderPath",
      uploaded_by_id: "uploadedById",
      change_note: "changeNote",
      created_at: "createdAt",
      is_confidential: "isConfidential",
      expires_at: "expiresAt",
    };
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const document = await prisma.caseDocument.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        versionNumber: true,
        originalName: true,
        storedName: true,
        url: true,
        documentType: true,
        mimeType: true,
        fileSize: true,
        folderPath: true,
        isConfidential: true,
        tags: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        uploadedBy: {
          select: {
            id: true,
            fullName: true, // uploader's name
          },
        },
      },
    });

    if (!document) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }

    // 5. orderBy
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
      documentId: id,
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

    const historicalCount = await prisma.documentVersion.count({
      where,
    });
    const total = historicalCount + 1;

    const rows = await prisma.documentVersion.findMany({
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

    const lastPage = Math.ceil(total / size) || 1;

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
      current_version: "CURRENT VERSION",
      version_number: "VERSION NUMBER",
      name: "NAME",
      original_name: "ORIGINAL NAME",
      stored_name: "STORED NAME",
      url: "URL",
      document_type: "DOCUMENT TYPE",
      mime_type: "MIME TYPE",
      file_size: "FILE SIZE",
      folder_path: "FOLDER PATH",
      is_confidential: "CONFIDENTIAL",
      tags: "TAGS",
      expires_at: "EXPIRES AT",
      change_note: "CHANGE NOTE",
      uploaded_by: "UPLOADED BY",
      uploaded_by_name: "UPLOADED BY NAME",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    const currentViewUrl = getSecureDocumentUrl(document.id, "view");
    const currentDownloadUrl = getSecureDocumentUrl(document.id, "download");

    const items = [
      {
        id: document.id,
        current_version: true,
        version_number: document.versionNumber,
        name: document.name,
        original_name: document.originalName,
        stored_name: document.storedName,
        url: currentViewUrl,
        view_url: currentViewUrl,
        download_url: currentDownloadUrl,
        document_type: document.documentType,
        mime_type: document.mimeType,
        file_size: document.fileSize,
        folder_path: document.folderPath,
        is_confidential: document.isConfidential,
        tags: document.tags,
        uploaded_by: document.uploadedById,
        uploaded_by_name: document.uploadedBy?.fullName ?? null,
        expires_at: getExpiresInDays(document.expiresAt),
        change_note: null,
        created_at: document.createdAt,
        updated_at: document.updatedAt,
      },
      ...rows.map((version) => {
        const vViewUrl = getSecureDocumentUrl(version.id, "view");
        const vDownloadUrl = getSecureDocumentUrl(version.id, "download");
        return {
          id: version.id,
          current_version: false,
          version_number: version.versionNumber,
          name: version.name,
          original_name: version.originalName,
          stored_name: version.storedName,
          url: vViewUrl,
          view_url: vViewUrl,
          download_url: vDownloadUrl,
          document_type: version.documentType ?? null,
          mime_type: version.mimeType,
          file_size: version.fileSize,
          folder_path: version.folderPath,
          is_confidential: version.isConfidential,
          tags: version.tags,
          uploaded_by: version.uploadedById,
          uploaded_by_name: version.uploadedBy?.fullName ?? null,
          expires_at: getExpiresInDays(version.expiresAt),
          change_note: version.changeNote,
          created_at: version.createdAt,
          updated_at: version.updatedAt,
        };
      }),
    ];
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VERSION_VIEW,
      resourceType: "document-version",
      resourceId: id,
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
    console.error("Error getting document versions:", error);
    throw error;
  }
};
export const getDocumentVersion = async (context) => {
  const { req } = context;
  const { id, versionId } = req.params;
  const organizationId = await getOrganizationId(req.headers);
  try {
    // Validate Organization
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Validate Document
    const document = await prisma.caseDocument.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });
    if (!document) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }
    // Validate Version
    const version = await prisma.documentVersion.findFirst({
      where: {
        id: versionId,
        documentId: id,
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

    if (!version) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Version not found.",
      };
    }
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VERSION_VIEW,
      resourceType: "document-version",
      resourceId: version.id,
      metadata: {
        documentId: version.documentId,
        versionNumber: version.versionNumber,
      },
    });

    const viewUrl = getSecureDocumentUrl(version.id, "view");
    const downloadUrl = getSecureDocumentUrl(version.id, "download");

    // Response
    return {
      id: version.id,
      document_id: version.documentId,
      version_number: version.versionNumber,
      name: version.name,
      original_name: version.originalName,
      stored_name: version.storedName,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      document_type: version.documentType,
      mime_type: version.mimeType,
      file_size: version.fileSize,
      folder_path: version.folderPath,
      is_confidential: version.isConfidential,
      tags: version.tags,
      expires_at: getExpiresInDays(version.expiresAt),
      change_note: version.changeNote,
      uploaded_by: version.uploadedById,
      uploaded_by_name: version.uploadedBy?.fullName || null,
      created_at: version.createdAt,
      updated_at: version.updatedAt,
    };
  } catch (error) {
    console.error("Error getting document version:", error.message || error);
    throw error;
  }
};

export const deleteDocumentVersion = async (context) => {
  const { req } = context;
  const { id: docId, versionId } = req.params;
  try {
    const userId = await getUserId(req.headers);
    const organizationId = await getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Verify parent document belongs to organization
    const parentDocument = await prisma.caseDocument.findFirst({
      where: {
        id: docId,
        organizationId,
        deletedAt: null,
      },
    });
    if (!parentDocument) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Parent document not found.",
      };
    }

    //  Find target version record
    const versionRecord = await prisma.documentVersion.findFirst({
      where: {
        id: versionId,
        documentId: docId,
      },
    });
    if (!versionRecord) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document version not found.",
      };
    }

    // 3. (Optional) Cleanup physical file from storage (Local / S3)
    if (versionRecord.folderPath && versionRecord.storedName) {
      const uploadDir = process.env.UPLOAD_DIR || "./uploads";
      const filePath = path.resolve(
        uploadDir,
        versionRecord.folderPath,
        versionRecord.storedName,
      );
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (err) {
          console.error("Failed to delete physical file for version:", err);
        }
      }
    }

    await prisma.documentVersion.delete({
      where: {
        id: versionId,
      },
    });
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VERSION_DELETE,
      resourceType: "document-version",
      resourceId: versionId,
      metadata: {
        documentId: docId,
        versionId,
        versionNumber: versionRecord.versionNumber,
        deletedBy: userId,
      },
    });

    return;
  } catch (error) {
    console.error("Error delete document version:", error);
    throw error;
  }
};
export const restoreDocumentVersion = async (context) => {
  const { req } = context;
  const { versionId } = req.params;
  try {
    const organizationId = await getOrganizationId(req.headers);
    const userId = getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const targetVersion = await prisma.documentVersion.findFirst({
      where: {
        id: versionId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!targetVersion) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document version not found.",
      };
    }

    const documentId = targetVersion.documentId;
    const existingDocument = await prisma.caseDocument.findUnique({
      where: {
        id: documentId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingDocument) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Document not found.",
      };
    }
    // Execute restoration transaction: Swap active document (CaseDocument) and target historical version (DocumentVersion)
    const updatedDocument = await prisma.$transaction(async (tx) => {
      // 1. Update target DocumentVersion record with current active CaseDocument state
      await tx.documentVersion.update({
        where: { id: targetVersion.id },
        data: {
          versionNumber: existingDocument.versionNumber,
          name: existingDocument.name,
          storedName: existingDocument.storedName,
          originalName: existingDocument.originalName,
          url: existingDocument.url,
          documentType: existingDocument.documentType,
          mimeType: existingDocument.mimeType,
          fileSize: existingDocument.fileSize,
          folderPath: existingDocument.folderPath,
          uploadedById: existingDocument.uploadedById,
          isConfidential: existingDocument.isConfidential,
          tags: existingDocument.tags,
          expiresAt: existingDocument.expiresAt,
          ocrText: existingDocument.ocrText,
          changeNote: `Moved to history when restoring version v${targetVersion.versionNumber}`,
        },
      });

      // 2. Update active CaseDocument with parameters from target version
      const restoredDoc = await tx.caseDocument.update({
        where: { id: documentId },
        data: {
          name: targetVersion.name,
          storedName: targetVersion.storedName,
          originalName: targetVersion.originalName,
          url: targetVersion.url,
          documentType: targetVersion.documentType,
          mimeType: targetVersion.mimeType,
          fileSize: targetVersion.fileSize,
          folderPath: targetVersion.folderPath,
          versionNumber: targetVersion.versionNumber,
          isConfidential: targetVersion.isConfidential,
          tags: targetVersion.tags,
          expiresAt: targetVersion.expiresAt,
          ocrText: targetVersion.ocrText,
        },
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

      return restoredDoc;
    });

    // Create audit log
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.DOCUMENT_VERSION_RESTORE,
      resourceType: "case-document",
      resourceId: documentId,
      metadata: {
        restoredFromVersionId: targetVersion.id,
        restoredVersionNumber: targetVersion.versionNumber,
        swappedOutVersionNumber: existingDocument.versionNumber,
      },
    });

    const viewUrl = getSecureDocumentUrl(updatedDocument.id, "view");
    const downloadUrl = getSecureDocumentUrl(updatedDocument.id, "download");

    return {
      id: updatedDocument.id,
      case_id: updatedDocument.caseId,
      organization_id: updatedDocument.organizationId,
      name: updatedDocument.name,
      stored_name: updatedDocument.storedName,
      original_name: updatedDocument.originalName,
      url: viewUrl,
      view_url: viewUrl,
      download_url: downloadUrl,
      document_type: updatedDocument.documentType,
      mime_type: updatedDocument.mimeType,
      file_size: updatedDocument.fileSize,
      folder_path: updatedDocument.folderPath,
      version_number: updatedDocument.versionNumber,
      version_count: updatedDocument._count?.versions ?? 0,
      is_confidential: updatedDocument.isConfidential,
      tags: updatedDocument.tags,
      expires_at: getExpiresInDays(updatedDocument.expiresAt),
      uploaded_by_id: updatedDocument.uploadedById,
      uploaded_by: updatedDocument.uploadedBy?.fullName ?? null,
      created_at: updatedDocument.createdAt,
      updated_at: updatedDocument.updatedAt,
    };
  } catch (error) {
    console.error("Error restoring document version:", error);
    throw error;
  }
};

/**
 * Get organization-wide document tree.
 * Groups documents by client → case → documentType with counts.
 */
export const getDocumentTree = async (context) => {
  const { req } = context;
  let { page, size, sort, search } = req.query || {};
  try {
    page = parseInt(page) || 1;
    size = parseInt(size) || 10;
    const skip = (page - 1) * size;
    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const sortFieldMap = {
      name: "fullName",
      email: "email",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = {
      fullName: "asc",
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
      isClient: true,
      deletedAt: null,
    };

    if (search?.trim()) {
      where.OR = [
        {
          fullName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          email: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    const [clients, total, unassignedCases] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: size,
        orderBy,
        select: {
          id: true,
          fullName: true,
          email: true,
          casesAsClient: {
            where: {
              organizationId,
              deletedAt: null,
            },
            select: {
              id: true,
              title: true,
              caseNumber: true,
              status: true,
              _count: {
                select: {
                  caseDocuments: true,
                },
              },
            },
          },
        },
      }),

      prisma.user.count({
        where,
      }),

      prisma.case.findMany({
        where: {
          organizationId,
          clientId: null,
          deletedAt: null,
        },
        select: {
          id: true,
          title: true,
          caseNumber: true,
          status: true,
          _count: {
            select: {
              caseDocuments: true,
            },
          },
        },
      }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();

      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "name");

      if (search?.trim()) {
        params.set("search", search.trim());
      }

      return `?${params.toString()}`;
    };

    const columns = {
      client_name: "Client Name",
      client_email: "Client Email",
      total_cases: "Total Cases",
      total_documents: "Total Documents",
    };

    const folders = clients.map((client) => ({
      client_id: client.id,
      client_name: client.fullName,
      client_email: client.email,
      total_cases: client.casesAsClient.length,
      total_documents: client.casesAsClient.reduce(
        (sum, item) => sum + item._count.caseDocuments,
        0,
      ),
      cases: client.casesAsClient.map((item) => ({
        case_id: item.id,
        title: item.title,
        case_number: item.caseNumber,
        status: item.status,
        document_count: item._count.caseDocuments,
      })),
    }));
    folders.push({
      client_id: null,
      client_name: "Unassigned (No Client)",
      client_email: null,
      total_cases: unassignedCases.length,
      total_documents: unassignedCases.reduce(
        (sum, item) => sum + item._count.caseDocuments,
        0,
      ),
      cases: unassignedCases.map((item) => ({
        case_id: item.id,
        title: item.title,
        case_number: item.caseNumber,
        status: item.status,
        document_count: item._count.caseDocuments,
      })),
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
      items: folders,
      columns,
    };
  } catch (error) {
    console.error("Error getting document tree:", error);
    throw error;
  }
};
//-on gong
/**
 * Get all documents for a specific client, grouped by case.
 */
export const getClientDocuments = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;
    const organizationId = getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    // Verify client belongs to this organization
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
        email: true,
      },
    });

    if (!client) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found.",
      };
    }

    // Get all cases with documents for this client
    const cases = await prisma.case.findMany({
      where: {
        organizationId,
        clientId: id,
        deletedAt: null,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        title: true,
        caseNumber: true,
        status: true,
        caseDocuments: {
          orderBy: {
            createdAt: "desc",
          },
          include: {
            uploadedBy: {
              select: {
                id: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    return {
      id: client.id,
      name: client.fullName,
      email: client.email,

      cases: cases.map((item) => ({
        case_id: item.id,
        title: item.title,
        case_number: item.caseNumber,
        status: item.status,
        document_count: item.caseDocuments.length,
        documents: item.caseDocuments.map((doc) => {
          const viewUrl = getSecureDocumentUrl(doc.id, "view");
          const downloadUrl = getSecureDocumentUrl(doc.id, "download");
          return {
            id: doc.id,
            name: doc.name,
            url: viewUrl,
            view_url: viewUrl,
            download_url: downloadUrl,
            document_type: doc.documentType,
            file_size: doc.fileSize,
            mime_type: doc.mimeType,
            original_name: doc.originalName,
            version_number: doc.versionNumber,
            uploaded_by_id: doc.uploadedById,
            uploaded_by_name: doc.uploadedBy?.fullName ?? null,
            created_at: doc.createdAt,
          };
        }),
      })),
    };
  } catch (error) {
    console.error("Error getting client documents:", error);
    throw error;
  }
};

/**
 * Get documents for a specific case, grouped by document type.
 */
export const getCaseDocumentTree = async (context) => {
  try {
    const { req } = context;
    const { id } = req.params;
    const { documentType } = req.query;
    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const caseData = await prisma.case.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        caseNumber: true,
        clientId: true,
        client: {
          select: {
            id: true,
            fullName: true,
          },
        },
      },
    });

    if (!caseData) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Case not found.",
      };
    }

    const documentWhere = {
      caseId: id,
      organizationId,
    };

    if (documentType) {
      documentWhere.documentType = documentType;
    }

    const documents = await prisma.caseDocument.findMany({
      where: documentWhere,
      orderBy: {
        createdAt: "desc",
      },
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

    const grouped = {};

    for (const doc of documents) {
      const type = doc.documentType || "other";

      if (!grouped[type]) {
        grouped[type] = [];
      }

      const viewUrl = getSecureDocumentUrl(doc.id, "view");
      const downloadUrl = getSecureDocumentUrl(doc.id, "download");

      grouped[type].push({
        id: doc.id,
        name: doc.name,
        url: viewUrl,
        view_url: viewUrl,
        download_url: downloadUrl,
        document_type: doc.documentType,
        file_size: doc.fileSize,
        mime_type: doc.mimeType,
        original_name: doc.originalName,
        version_number: doc.versionNumber,
        version_count: doc._count.versions,
        uploaded_by_id: doc.uploadedById,
        uploaded_by_name: doc.uploadedBy?.fullName ?? null,
        created_at: doc.createdAt,
        updated_at: doc.updatedAt,
      });
    }

    const folders = Object.entries(grouped).map(([type, docs]) => ({
      folder_name: type,
      document_count: docs.length,
      documents: docs,
    }));

    return {
      id: caseData.id,
      title: caseData.title,
      case_number: caseData.caseNumber,
      client_id: caseData.clientId,
      client_name: caseData.client?.fullName ?? null,
      total_documents: documents.length,
      folders,
    };
  } catch (error) {
    console.error("Error getting case document tree:", error);
    throw error;
  }
};

/**
 * Restore a specific item from trash.
 */
export const restoreFromTrash = async (context) => {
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
      if (trashItem.sourceType === "document") {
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
            name: trashItem.name,
            url: trashItem.url,
            originalName: trashItem.originalName,
            mimeType: trashItem.mimeType,
            fileSize: trashItem.fileSize,
            folderPath: trashItem.folderPath,
            documentType: trashItem.documentType,
            versionNumber: trashItem.versionNumber || 1,
            caseId: trashItem.caseId,
            organizationId: trashItem.organizationId,
            clientId: trashItem.clientId,
            uploadedById: trashItem.uploadedById || userId,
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

/**
 * Permanently delete a specific item from trash.
 */
export const deleteFromTrash = async (context) => {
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
        message: "Trash item not found.",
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
    console.error("Error permanently deleting trash item:", error);
    throw error;
  }
};

/**
 * Clear entire trash for the current user within the organization.
 */
export const clearTrash = async (context) => {
  try {
    const { req } = context;
    const userId = getUserId(req.headers);
    const organizationId = getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const trashItems = await prisma.trashedDocument.findMany({
      where: {
        trashedById: userId,
        organizationId,
      },
    });

    if (!trashItems.length) {
      return {
        message: "Trash is already empty.",
        deleted_count: 0,
      };
    }

    const storageConfig = await getStorageConfigByOrgId(organizationId);

    // Delete physical files (best effort)
    for (const item of trashItems) {
      if (item.folderPath || item.url) {
        try {
          const filePath = item.folderPath
            ? `${item.folderPath}/${item.name}`
            : item.url;

          await storageService.delete(filePath, storageConfig);
        } catch (fileError) {
          console.error(
            `Error deleting physical file for trash item ${item.id}:`,
            fileError,
          );
        }
      }
    }

    await prisma.trashedDocument.deleteMany({
      where: {
        trashedById: userId,
        organizationId,
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.TRASH_CLEAR_ALL,
      resourceType: "document",
      metadata: {
        deleted_count: trashItems.length,
      },
    });

    return {
      message: "Trash cleared successfully.",
      deleted_count: trashItems.length,
    };
  } catch (error) {
    console.error("Error clearing trash:", error);
    throw error;
  }
};
