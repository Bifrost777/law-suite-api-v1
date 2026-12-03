import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const generateFolderPath = (organizationId, caseData) => {
  const base = `organizations/${organizationId}`;
  
  if (caseData.clientId) {
    return `${base}/clients/${caseData.clientId}/cases/${caseData.id}/${caseData.documentType || "documents"}`;
  }
  
  return `${base}/cases/${caseData.id}/${caseData.documentType || "documents"}`;
};

export const getFileUrl = (filename) => {
  const baseUrl = process.env.UPLOAD_BASE_URL || "http://localhost:8703/uploads";
  return `${baseUrl}/${filename}`;
};

export const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
};

export const getFileExtension = (filename) => {
  return path.extname(filename).toLowerCase().slice(1);
};

export const isImageFile = (mimeType) => {
  return mimeType?.startsWith("image/");
};

export const isPdfFile = (mimeType) => {
  return mimeType === "application/pdf";
};

export const isDocumentFile = (mimeType) => {
  const docTypes = [
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
  ];
  return docTypes.includes(mimeType);
};

export const isArchiveFile = (mimeType) => {
  return ["application/zip", "application/x-rar-compressed", "application/x-zip-compressed"].includes(mimeType);
};