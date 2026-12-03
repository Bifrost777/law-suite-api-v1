import localStorage from "./localStorage.js";
import s3Storage from "./s3Storage.js";

export const storageService = {
  async upload(file, config) {
    const backend = config.storageBackend || "local";
    
    if (backend === "s3") {
      // Only use S3 if fully configured
      if (s3Storage.isConfigured(config)) {
        return s3Storage.upload(file, config);
      }
      // Fall back to local if S3 not configured
      console.log("S3 not fully configured, falling back to local storage");
    }
    
    return localStorage.upload(file, config);
  },

  async delete(filePath, config) {
    const backend = config.storageBackend || "local";
    
    if (backend === "s3" && s3Storage.isConfigured(config)) {
      try {
        return await s3Storage.delete(filePath, config);
      } catch (error) {
        console.error("S3 delete error, falling back to local:", error.message);
      }
    }
    
    return localStorage.delete(filePath, config);
  },

  getUrl(filePath, config) {
    const backend = config.storageBackend || "local";
    
    if (backend === "s3" && s3Storage.isConfigured(config)) {
      return s3Storage.getUrl(filePath, config);
    }
    
    return localStorage.getUrl(filePath);
  },

  getDefaultConfig() {
    return {
      storageBackend: "local",
      s3BucketName: null,
      s3Region: null,
      s3AccessKeyId: null,
      s3SecretAccessKey: null,
      s3Endpoint: null,
    };
  },
};

export default storageService;