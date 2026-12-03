import prisma from "../config/prismaClient.js";

import { DEFAULT_STORAGE_CONFIG } from "../config/uploadConfig.js";

export const getOrganizationStorageConfig = async (organizationId) => {
  if (!organizationId) {
    return DEFAULT_STORAGE_CONFIG;
  }

  const settings = await prisma.organizationSettings.findUnique({
    where: {
      organizationId,
    },
  });

  if (!settings) {
    return DEFAULT_STORAGE_CONFIG;
  }

  return {
    ...DEFAULT_STORAGE_CONFIG,
    storageBackend:
      settings.storageBackend || DEFAULT_STORAGE_CONFIG.storageBackend,
    allowedExtensions:
      settings.allowedExtensions?.length > 0
        ? settings.allowedExtensions
        : DEFAULT_STORAGE_CONFIG.allowedExtensions,
    maxFileSizeMB:
      settings.maxFileSizeMB ?? DEFAULT_STORAGE_CONFIG.maxFileSizeMB,
    s3AccessKeyId: settings.s3AccessKeyId,
    s3BucketName: settings.s3BucketName,
    s3Endpoint: settings.s3Endpoint,
    s3Region: settings.s3Region,
    s3SecretAccessKey: settings.s3SecretAccessKey,
    maxDocumentVersions:
      settings.maxDocumentVersions ??
      DEFAULT_STORAGE_CONFIG.maxDocumentVersions,
  };
};
