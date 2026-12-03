import prisma from "../config/prismaClient.js";
import {
  HTTP_NOT_FOUND,
  HTTP_CONFLICT,
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_FORBIDDEN,
  HTTP_UNAUTHORIZED,
  HTTP_BAD_REQUEST,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { DEFAULT_STORAGE_CONFIG } from "../config/uploadConfig.js";
import {
  buildCategoryResponse,
  mergeAndFlattenCategoryExtensions,
} from "../utils/fileExtensionCategories.js";


/**
 * Company / Organization Settings Repositories
 */
export const getCompanySettingsRepo = async (context) => {
  const { req } = context;
  const targetId = req.params?.id;
  const headerOrgId = getOrganizationId(req.headers);
  const organizationId = targetId || headerOrgId;

  try {
    if (!organizationId && !targetId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    let settings;
    if (targetId) {
      settings = await prisma.organizationSettings.findFirst({
        where: {
          OR: [{ id: targetId }, { organizationId: targetId }],
        },
      });

      if (!settings) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Organization settings not found",
        };
      }
    } else {
      settings = await prisma.organizationSettings.findUnique({
        where: { organizationId },
      });

      if (!settings) {
        return {
          id: null,
          organizationId,
          logo: null,
          favicon: null,
          title: null,
          timezone: "UTC",
        };
      }
    }

    await createAuditLog(context, {
      organizationId: settings.organizationId,
      action: AUDIT_ACTIONS.SETTINGS_VIEW,
      resourceType: "company-settings",
      resourceId: settings.id,
      metadata: { timezone: settings.timezone },
    });

    return {
      id: settings.id,
      organizationId: settings.organizationId,
      logo: settings.logo,
      favicon: settings.favicon,
      title: settings.title,
      timezone: settings.timezone,
      created_at: settings.createdAt,
      updated_at: settings.updatedAt,
    };
  } catch (error) {
    console.log(`Error in getCompanySettingsRepo: ${error.message}`);
    throw error;
  }
};

export const updateCompanySettingsRepo = async (context) => {
  const { req } = context;
  const { logo, favicon, title, timezone } = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const existingSettings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    const dataToUpdate = {};
    if (logo !== undefined) dataToUpdate.logo = logo;
    if (favicon !== undefined) dataToUpdate.favicon = favicon;
    if (title !== undefined) dataToUpdate.title = title;
    if (timezone !== undefined) dataToUpdate.timezone = timezone;

    let result;
    if (existingSettings) {
      result = await prisma.organizationSettings.update({
        where: { organizationId },
        data: dataToUpdate,
      });
    } else {
      result = await prisma.organizationSettings.create({
        data: {
          organizationId,
          logo: logo || null,
          favicon: favicon || null,
          title: title || null,
          timezone: timezone || null,
          createdById: getUserId(req.headers),
        },
      });
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.SETTINGS_UPDATE,
      resourceType: "company-settings",
      resourceId: result.id,
      metadata: {
        logo: result.logo,
        favicon: result.favicon,
        title: result.title,
        timezone: result.timezone,
      },
    });

    return {
      id: result.id,
      organizationId: result.organizationId,
      logo: result.logo,
      favicon: result.favicon,
      title: result.title,
      timezone: result.timezone,
      created_at: result.createdAt,
      updated_at: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error in updateCompanySettingsRepo: ${error.message}`);
    throw error;
  }
};
/**
 * Storage configuration repositories
 */
export const getStorageConfigRepo = async (context) => {
  const { req } = context;
  const organizationId = await getOrganizationId(req.headers);
  try {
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

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.STORAGE_CONFIG_VIEW,
      resourceType: "storage-config",
      metadata: { storageBackend: settings.storageBackend },
    });

    return {
      storageBackend: settings.storageBackend || DEFAULT_STORAGE_CONFIG.storageBackend,
      s3BucketName: settings.s3BucketName || null,
      s3Region: settings.s3Region || null,
      s3Endpoint: settings.s3Endpoint || null,
      maxFileSizeMB: settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions: buildCategoryResponse(settings.allowedExtensions),
      maxDocumentVersions:
        settings.maxDocumentVersions ?? DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };
  } catch (error) {
    console.log(`Error in getStorageConfigRepo: ${error.message}`);
    throw error;
  }
};

export const updateStorageConfigRepo = async (context) => {
  const { req } = context;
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
  const organizationId = await getOrganizationId(req.headers);
  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }
    const existingSettings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    let processedExtensions = existingSettings?.allowedExtensions || [];
    if (allowedExtensions !== undefined && allowedExtensions !== null) {
      if (Array.isArray(allowedExtensions) && allowedExtensions.length > 0 && typeof allowedExtensions[0] === "object") {
        processedExtensions = mergeAndFlattenCategoryExtensions(allowedExtensions, existingSettings?.allowedExtensions || []);
      } else if (Array.isArray(allowedExtensions)) {
        processedExtensions = allowedExtensions;
      }
    }

    let settings;
    const dataToSave = {
      storageBackend: storageBackend || "local",
      s3BucketName: s3BucketName !== undefined ? s3BucketName : existingSettings?.s3BucketName ?? null,
      s3Region: s3Region !== undefined ? s3Region : existingSettings?.s3Region ?? null,
      s3AccessKeyId: s3AccessKeyId !== undefined ? s3AccessKeyId : existingSettings?.s3AccessKeyId ?? null,
      s3SecretAccessKey: s3SecretAccessKey !== undefined ? s3SecretAccessKey : existingSettings?.s3SecretAccessKey ?? null,
      s3Endpoint: s3Endpoint !== undefined ? s3Endpoint : existingSettings?.s3Endpoint ?? null,
      maxFileSizeMB: maxFileSizeMB !== undefined ? maxFileSizeMB : existingSettings?.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions: processedExtensions,
      maxDocumentVersions: maxDocumentVersions !== undefined ? maxDocumentVersions : existingSettings?.maxDocumentVersions ?? DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };

    if (existingSettings) {
      settings = await prisma.organizationSettings.update({
        where: { organizationId },
        data: dataToSave,
      });
    } else {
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
    return {
      storageBackend: settings.storageBackend,
      s3BucketName: settings.s3BucketName,
      s3Region: settings.s3Region,
      s3Endpoint: settings.s3Endpoint,
      maxFileSizeMB: settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions: buildCategoryResponse(settings.allowedExtensions),
      maxDocumentVersions:
        settings.maxDocumentVersions ?? DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };
  } catch (error) {
    console.log(`Error in updateStorageConfigRepo: ${error.message}`);
    throw error;
  }
};

export const getStorageConfigByOrgId = async (organizationId) => {
  try {
    if (!organizationId) {
      return DEFAULT_STORAGE_CONFIG;
    }

    const settings = await prisma.organizationSettings.findUnique({
      where: { organizationId },
    });

    if (!settings) {
      return DEFAULT_STORAGE_CONFIG;
    }

    return {
      ...DEFAULT_STORAGE_CONFIG,
      storageBackend: settings.storageBackend || DEFAULT_STORAGE_CONFIG.storageBackend,
      s3BucketName: settings.s3BucketName || null,
      s3Region: settings.s3Region || null,
      s3Endpoint: settings.s3Endpoint || null,
      s3AccessKeyId: settings.s3AccessKeyId || null,
      s3SecretAccessKey: settings.s3SecretAccessKey || null,
      maxFileSizeMB: settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
      allowedExtensions:
        settings.allowedExtensions?.length > 0
          ? settings.allowedExtensions
          : DEFAULT_STORAGE_CONFIG.allowedExtensions,
      maxDocumentVersions:
        settings.maxDocumentVersions ?? DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
    };
  } catch (error) {
    console.log(`Error in getStorageConfigByOrgId: ${error.message}`);
    throw error;
  }
};

export const getAllowedFileExtensionsRepo = async (context) => {
  const { req } = context;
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
      allowedExtensions: true,
    },
  });

  const result = buildCategoryResponse(settings?.allowedExtensions);

  await createAuditLog(context, {
    organizationId,
    action: AUDIT_ACTIONS.SETTINGS_VIEW,
    resourceType: "file-extensions",
  });

  return result;
};

export const updateAllowedFileExtensionsRepo = async (context) => {
  const { req } = context;
  const organizationId = await getOrganizationId(req.headers);

  if (!organizationId) {
    throw {
      status: HTTP_NOT_FOUND,
      message: "Organization not found",
    };
  }

  const existingSettings = await prisma.organizationSettings.findUnique({
    where: { organizationId },
    select: {
      id: true,
      allowedExtensions: true,
    },
  });

  const updatedFlatExtensions = mergeAndFlattenCategoryExtensions(
    req.body,
    existingSettings?.allowedExtensions || []
  );

  let settings;
  if (existingSettings) {
    settings = await prisma.organizationSettings.update({
      where: { organizationId },
      data: {
        allowedExtensions: updatedFlatExtensions,
      },
    });
  } else {
    settings = await prisma.organizationSettings.create({
      data: {
        organizationId,
        allowedExtensions: updatedFlatExtensions,
      },
    });
  }

  await createAuditLog(context, {
    organizationId,
    action: AUDIT_ACTIONS.SETTINGS_UPDATE,
    resourceType: "settings",
    resourceId: settings.id,
    metadata: {
      allowedExtensions: settings.allowedExtensions,
    },
  });

  return buildCategoryResponse(settings.allowedExtensions);
};

