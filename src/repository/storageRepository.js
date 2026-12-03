import prisma from "../config/prismaClient.js";
import { HTTP_BAD_REQUEST, HTTP_FORBIDDEN, HTTP_NOT_FOUND, AUDIT_ACTIONS } from "../utils/constants.js";
import { getOrganizationId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";
import { DEFAULT_STORAGE_CONFIG } from "../config/uploadConfig.js";
import { getOrganizationStorageConfig } from "../services/storageConfigService.js";
import {
  buildCategoryResponse,
  mergeAndFlattenCategoryExtensions,
} from "../utils/fileExtensionCategories.js";


export const getStorageConfigRepo = async (context) => {
  const { req } = context;
  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const settings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
      select: {
        storageBackend: true,
        s3BucketName: true,
        s3Region: true,
        s3Endpoint: true,
        maxFileSizeMB: true,
        allowedExtensions: true,
        maxDocumentVersions: true,
      },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.STORAGE_CONFIG_VIEW,
      resourceType: "settings",
      metadata: {
        storageBackend: settings?.storageBackend || DEFAULT_STORAGE_CONFIG.storageBackend,
      },
    });

    if (!settings) {
      return {
        storageBackend: DEFAULT_STORAGE_CONFIG.storageBackend,
        s3BucketName: null,
        s3Region: null,
        s3Endpoint: null,
        maxFileSizeMB: DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
        allowedExtensions: buildCategoryResponse([]),
        maxDocumentVersions: DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
      };
    }

    return {
      storageBackend:
        settings.storageBackend || DEFAULT_STORAGE_CONFIG.storageBackend,
      s3BucketName: settings.s3BucketName || null,
      s3Region: settings.s3Region || null,
      s3Endpoint: settings.s3Endpoint || null,
      maxFileSizeMB:
        settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions: buildCategoryResponse(settings.allowedExtensions),
      maxDocumentVersions:
        settings.maxDocumentVersions ??
        DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };
  } catch (error) {
    console.log(`Error in getStorageConfigRepo: ${error.message}`);
    throw error;
  }
};

export const updateStorageConfigRepo = async (context) => {
  const { req } = context;
  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const {
      storageBackend,
      s3BucketName,
      s3Region,
      s3AccessKeyId,
      s3SecretAccessKey,
      s3Endpoint,
      maxFileSizeMB,
      allowedExtensions,
      maxDocumentVersions,
    } = req.body;

    // Check if settings exist
    const existingSettings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    let processedExtensions = existingSettings?.allowedExtensions || [];
    if (allowedExtensions !== undefined && allowedExtensions !== null) {
      if (
        Array.isArray(allowedExtensions) &&
        allowedExtensions.length > 0 &&
        typeof allowedExtensions[0] === "object"
      ) {
        processedExtensions = mergeAndFlattenCategoryExtensions(
          allowedExtensions,
          existingSettings?.allowedExtensions || [],
        );
      } else if (Array.isArray(allowedExtensions)) {
        processedExtensions = allowedExtensions;
      }
    }

    let settings;

    const dataToSave = {
      storageBackend: storageBackend || "local",
      s3BucketName:
        s3BucketName !== undefined
          ? s3BucketName
          : (existingSettings?.s3BucketName ?? null),
      s3Region:
        s3Region !== undefined
          ? s3Region
          : (existingSettings?.s3Region ?? null),
      s3AccessKeyId:
        s3AccessKeyId !== undefined
          ? s3AccessKeyId
          : (existingSettings?.s3AccessKeyId ?? null),
      s3SecretAccessKey:
        s3SecretAccessKey !== undefined
          ? s3SecretAccessKey
          : (existingSettings?.s3SecretAccessKey ?? null),
      s3Endpoint:
        s3Endpoint !== undefined
          ? s3Endpoint
          : (existingSettings?.s3Endpoint ?? null),
      maxFileSizeMB:
        maxFileSizeMB !== undefined
          ? maxFileSizeMB
          : (existingSettings?.maxFileSizeMB ??
            DEFAULT_STORAGE_CONFIG.maxFileSizeMB),
      allowedExtensions: processedExtensions,
      maxDocumentVersions:
        maxDocumentVersions !== undefined
          ? maxDocumentVersions
          : (existingSettings?.maxDocumentVersions ??
            DEFAULT_STORAGE_CONFIG.maxDocumentVersions),
    };

    if (existingSettings) {
      // Update existing
      settings = await prisma.organizationSettings.update({
        where: { organizationId },
        data: dataToSave,
      });
    } else {
      // Create new
      settings = await prisma.organizationSettings.create({
        data: {
          organizationId,
          ...dataToSave,
        },
      });
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.STORAGE_CONFIG_UPDATE,
      resourceType: "settings",
      resourceId: settings.id,
      metadata: {
        storageBackend: settings.storageBackend,
        s3BucketName: settings.s3BucketName,
      },
    });

    // Return without sensitive data
    return {
      storageBackend: settings.storageBackend,
      s3BucketName: settings.s3BucketName,
      s3Region: settings.s3Region,
      s3Endpoint: settings.s3Endpoint,
      maxFileSizeMB:
        settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions: buildCategoryResponse(settings.allowedExtensions),
      maxDocumentVersions:
        settings.maxDocumentVersions ??
        DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };
  } catch (error) {
    console.log(`Error in updateStorageConfigRepo: ${error.message}`);
    throw error;
  }
};

export const getStorageConfigByOrgId = async (organizationId) => {
  try {
    return await getOrganizationStorageConfig(organizationId);
  } catch (error) {
    console.log(`Error in getStorageConfigByOrgId: ${error.message}`);
    throw error;
  }
};
