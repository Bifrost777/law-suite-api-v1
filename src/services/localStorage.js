import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";

const ensureDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

export const localStorage = {
  async upload(file, options = {}) {
    const { folderPath } = options;

    let destination = UPLOAD_DIR;
    if (folderPath) {
      destination = path.join(UPLOAD_DIR, folderPath);
    }

    ensureDir(destination);

    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const filename = uniqueSuffix + ext;

    const filePath = path.join(destination, filename);

    if (file.path && file.path !== filePath) {
      fs.copyFileSync(file.path, filePath);
      fs.unlinkSync(file.path);
    }

    return {
      path: folderPath ? `${folderPath}/${filename}` : filename,
      filename,
      url: `${process.env.UPLOAD_BASE_URL || "http://localhost:8703/uploads"}/${folderPath ? folderPath + "/" + filename : filename}`,
    };
  },

  async delete(filePath, options = {}) {
    const fullPath = filePath.includes(UPLOAD_DIR)
      ? filePath
      : path.join(UPLOAD_DIR, filePath);

    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
    return false;
  },

  getUrl(filePath) {
    if (filePath.startsWith("http")) {
      return filePath;
    }
    return `${process.env.UPLOAD_BASE_URL || "http://localhost:8703/uploads"}/${filePath}`;
  },

  getConfig() {
    return {
      backend: "local",
      uploadDir: UPLOAD_DIR,
    };
  },
};

export default localStorage;
