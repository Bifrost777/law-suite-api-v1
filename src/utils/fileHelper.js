import fs from "fs";
import path from "path";

export const removeTempFile = (file) => {
  try {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  } catch (error) {
    console.error("Temp file cleanup failed:", error.message);
  }
};

export const ensureDirectoryExists = (dirPath) => {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch (error) {
    console.error("Failed to create directory:", error.message);
  }
};

export const deleteUploadedFile = (relativePath) => {
  try {
    if (!relativePath) return;
    const fullPath = path.join(process.cwd(), relativePath.replace(/^\/+/, ""));
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (error) {
    console.error("Failed to delete uploaded file:", error.message);
  }
};
