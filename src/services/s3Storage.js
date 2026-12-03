// S3 Storage Adapter - For future use when user configures S3
// Will be loaded dynamically when storageBackend === "s3"

export const s3Storage = {
  async upload(file, options = {}) {
    // This will be implemented when AWS SDK is added
    // For now, return a placeholder that falls back to local
    throw new Error("S3 storage not configured. Please configure S3 credentials in settings.");
  },

  async delete(filePath, options = {}) {
    throw new Error("S3 storage not configured");
  },

  getUrl(filePath, options = {}) {
    // Generate S3 URL based on bucket configuration
    const { s3BucketName, s3Region, s3Endpoint } = options;
    
    if (s3Endpoint) {
      return `${s3Endpoint}/${s3BucketName}/${filePath}`;
    }
    
    return `https://${s3BucketName}.s3.${s3Region}.amazonaws.com/${filePath}`;
  },

  getConfig(s3Config) {
    return {
      backend: "s3",
      bucketName: s3Config.s3BucketName,
      region: s3Config.s3Region,
      endpoint: s3Config.s3Endpoint,
    };
  },

  isConfigured(s3Config) {
    return !!(
      s3Config.s3BucketName &&
      s3Config.s3AccessKeyId &&
      s3Config.s3SecretAccessKey &&
      s3Config.s3Region
    );
  },
};

export default s3Storage;