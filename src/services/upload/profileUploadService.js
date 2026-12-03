import {
  uploadFiles,
  UPLOAD_BASE_DIRS,
} from "../../utils/uploadHelper.js";

export const uploadProfileImages =
  async ({
    files,
    organizationId,
    storageConfig,
  }) => {

    return await uploadFiles({

      files,

      organizationId,

      storageConfig,

      baseDir:
        UPLOAD_BASE_DIRS.PUBLIC,

      finalDir: "profile",

    });
  };

export const processProfileUpload =
  async (file, organizationId, storageConfig) => {

    const result = await uploadFiles({

      files: { logo: [file] },

      organizationId,

      storageConfig,

      baseDir:
        UPLOAD_BASE_DIRS.PUBLIC,

      finalDir: "profile",

    });

    return result.logoUrl;
  };