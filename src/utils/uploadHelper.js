import fs from "fs";
import path from "path";

import storageService from "../services/storageService.js";
import { validateFile } from "./fileValidationHelper.js";

export const UPLOAD_BASE_DIRS = {
  PUBLIC: "public",
  PRIVATE: "private",
  TEMP: "temp",
};

/**
 * Generate relative upload path
 *
 * Example:
 * public/organizations/org123/users/user1/profile
 * private/organizations/org123/cases/case123/documents
 */
export const getUploadPath = ({
  organizationId,
  baseDir = UPLOAD_BASE_DIRS.PUBLIC,
  finalDir,
}) => {
  return path.join(baseDir,`orgId-${organizationId}`, `caseId-${finalDir}`);
};

/**
 * Create directory if it doesn't exist.
 * Used only for local storage.
 */
export const ensureDirectoryExists = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, {
      recursive: true,
    });
  }
};

/**
 * Upload a single file.
 *
 * Returns:
 * {
 *   filename,
 *   url,
 *   folderPath,
 *   fileSize,
 *   mimeType,
 *   originalName
 * }
 */
export const uploadFile = async ({
  file,
  organizationId,
  storageConfig,
  baseDir = UPLOAD_BASE_DIRS.PUBLIC,
  finalDir,
}) => {
  try {
    if (!file) {
      throw new Error("No file provided.");
    }

    // Validate file
    validateFile(file, storageConfig);

    // Relative upload path
    const folderPath = getUploadPath({
      organizationId,
      baseDir,
      finalDir,
    });

    // Local directory (ignored by S3)
    const fullFolderPath = path.resolve("uploads", folderPath);

    ensureDirectoryExists(fullFolderPath);

    // Upload
    const result = await storageService.upload(file, {
      ...storageConfig,
      folderPath,
    });

    return {
      filename: result.filename,
      url: result.url,
      folderPath,
      fileSize: file.size,
      mimeType: file.mimetype,
      originalName: file.originalname,
    };
  } catch (error) {
    console.error(`Upload failed: ${error.message}`);
    throw error;
  }
};

/**
 * Upload multiple files.
 *
 * Works with:
 * upload.fields(...)
 */
export const uploadFiles = async ({
  files,
  organizationId,
  storageConfig,
  baseDir = UPLOAD_BASE_DIRS.PUBLIC,
  finalDir,
}) => {
  try {
    const uploadedFiles = {};

    for (const key in files) {
      const file = files[key]?.[0];

      if (!file) continue;

      uploadedFiles[key] = await uploadFile({
        file,
        organizationId,
        storageConfig,
        baseDir,
        finalDir,
      });
    }

    return uploadedFiles;
  } catch (error) {
    console.error(`Upload failed: ${error.message}`);
    throw error;
  }
};
