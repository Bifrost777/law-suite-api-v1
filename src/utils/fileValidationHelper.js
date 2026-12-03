import path from "path";

import { HTTP_BAD_REQUEST } from "./constants.js";
import { extractFlatExtensions } from "./fileExtensionCategories.js";
import { ALLOWED_EXTENSIONS } from "../config/uploadConfig.js";

/**
 * Validate uploaded file against organization storage settings.
 *
 * @param {Object} file - Multer uploaded file
 * @param {Object} storageConfig - Organization storage configuration
 */
export const validateFile = (file, storageConfig) => {
  if (!file) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: "File is required.",
    };
  }

  // Validate file size
  const maxFileSizeMB = storageConfig?.maxFileSizeMB || 10;
  const maxFileSizeBytes = maxFileSizeMB * 1024 * 1024;

  if (file.size > maxFileSizeBytes) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: `File size exceeds the maximum allowed limit of ${maxFileSizeMB} MB.`,
    };
  }

  // Validate file extension
  const extension = path
    .extname(file.originalname)
    .replace(".", "")
    .toLowerCase();

  const extracted = extractFlatExtensions(storageConfig?.allowedExtensions);
  const allowedExtensions = extracted.length > 0 ? extracted : ALLOWED_EXTENSIONS;

  if (!allowedExtensions.includes(extension)) {
    throw {
      status: HTTP_BAD_REQUEST,
      message: `Invalid file type. Allowed file types: ${allowedExtensions.join(", ")}.`,
    };
  }

  return true;
};