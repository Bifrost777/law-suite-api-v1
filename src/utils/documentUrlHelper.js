import prisma from "../config/prismaClient.js";
import { getOrganizationId, getUserId, getRole } from "./helper.js";
import { HTTP_FORBIDDEN, HTTP_NOT_FOUND } from "./constants.js";


/**
 * Format a document ID into a secure proxy stream URL
 */
export const getSecureDocumentUrl = (documentId, action = "view") => {
  if (!documentId) return null;

  let rawBase =
    process.env.Base_URL ||
    process.env.BASE_URL ||
    process.env.APP_URL ||
    "";
  rawBase = rawBase.trim().replace(/\/$/, "");

  if (!rawBase && process.env.UPLOAD_BASE_URL) {
    try {
      const parsed = new URL(process.env.UPLOAD_BASE_URL);
      rawBase = `${parsed.protocol}//${parsed.host}`;
    } catch (e) {
      rawBase = "";
    }
  }

  const apiPrefix = process.env.API_PREFIX || "/api/v1";
  const cleanPrefix = apiPrefix.startsWith("/") ? apiPrefix : `/${apiPrefix}`;

  return `${rawBase}${cleanPrefix}/documents/${documentId}/${action}`;
};

/**
 * Format a document object or list of document objects for API response
 * Replaces raw physical paths/URLs with secure stream proxy endpoints
 */
export const formatDocumentResponse = (doc) => {
  if (!doc) return doc;

  if (Array.isArray(doc)) {
    return doc.map(formatDocumentResponse);
  }

  const viewUrl = getSecureDocumentUrl(doc.id, "view");
  const downloadUrl = getSecureDocumentUrl(doc.id, "download");

  // Create formatted object without leaking physical path details
  const { folderPath, storedName, ...rest } = doc;

  return {
    ...rest,
    url: viewUrl,
    view_url: viewUrl,
    download_url: downloadUrl,
  };
};

/**
 * Perform tiered authorization check for document access
 * Checks organization, case membership, client ownership, and confidentiality flags
 */
export const verifyDocumentAccess = async (context, document) => {
  const { req } = context;
  const organizationId = await getOrganizationId(req.headers);
  const currentUserId = await getUserId(req.headers);
  const userRole = (await getRole(req.headers)) || "";

  if (!organizationId) {
    throw {
      status: HTTP_FORBIDDEN,
      message: "Super Admin cannot access organization-specific resources.",
    };
  }

  if (document.organizationId !== organizationId) {
    throw {
      status: HTTP_FORBIDDEN,
      message: "You do not have access to documents in another organization.",
    };
  }

  const isClient = typeof userRole === "string" ? userRole.includes("client") : Array.isArray(userRole) ? userRole.includes("client") : false;
  const isOrgAdmin = typeof userRole === "string" ? (userRole.includes("admin") || userRole.includes("owner")) : Array.isArray(userRole) ? (userRole.includes("admin") || userRole.includes("owner")) : false;

  // 1. Client checks
  if (isClient) {
    if (document.case && document.case.clientId !== currentUserId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You can only access documents from your own cases.",
      };
    }
    if (document.isConfidential) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Clients cannot access confidential case documents.",
      };
    }
    return true;
  }

  // 2. Org Admin or Creator or Primary Assigned Lawyer
  const isCreator = document.uploadedById === currentUserId || document.case?.createdById === currentUserId;
  const isAssignedLawyer = document.case?.assignedTo === currentUserId;

  if (isOrgAdmin || isCreator || isAssignedLawyer) {
    return true;
  }

  // 3. Case Membership check
  if (document.caseId) {
    const isMember = await prisma.caseMember.findFirst({
      where: {
        caseId: document.caseId,
        userId: currentUserId,
      },
    });

    if (!isMember) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access denied. You are not an assigned member of this case.",
      };
    }

    // Confidential document check for case members
    if (document.isConfidential && !isCreator && !isAssignedLawyer) {
      // Check if user has explicit confidential document permission from token permissions or check role
      const userPermissions = req.userPermissions || [];
      const canViewConfidential = userPermissions.includes("view-confidential-document");
      if (!canViewConfidential) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "Access denied. Confidential document requires elevated permissions.",
        };
      }
    }
  }

  return true;
};
