import multer from "multer";
import path from "path";
import fs from "fs";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads/temp";

const MAX_FILE_SIZE =
  parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024;

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);

    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
});

export const ALLOWED_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "txt",
  "jpg",
  "jpeg",
  "png",
  "xls",
  "xlsx",
  "zip",
  "rar",
];

export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE;

export const DEFAULT_STORAGE_CONFIG = {
  storageBackend: "local",
  allowedExtensions: ALLOWED_EXTENSIONS,
  maxFileSizeMB: MAX_FILE_SIZE / (1024 * 1024),

  s3AccessKeyId: null,
  s3BucketName: null,
  s3Endpoint: null,
  s3Region: null,
  s3SecretAccessKey: null,

  maxDocumentVersions: 10,
};

export const getUploadDir = () => UPLOAD_DIR;
