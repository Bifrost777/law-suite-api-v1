import Joi from "joi";

const storageBackendOptions = ["local", "s3"];

// Category object schema: { type: "Office", extensions: ["doc", "docx"] }
const extensionCategorySchema = Joi.object({
  type: Joi.string().trim().required().messages({
    "string.base": "Category type must be a string.",
    "any.required": "Category type is required.",
  }),
  extensions: Joi.array()
    .items(Joi.string().trim().lowercase())
    .required()
    .messages({
      "array.base": "Extensions must be an array of strings.",
      "any.required": "Extensions array is required.",
    }),
});

export const updateStorageSchema = Joi.object({
  storageBackend: Joi.string()
    .valid(...storageBackendOptions)
    .default("local")
    .messages({
      "any.only": "Storage backend must be 'local' or 's3'.",
    }),

  s3BucketName: Joi.string().trim().optional().allow(""),

  s3Region: Joi.string().trim().optional().allow(""),

  s3AccessKeyId: Joi.string().trim().optional().allow(""),

  s3SecretAccessKey: Joi.string().trim().optional().allow(""),

  s3Endpoint: Joi.string().trim().uri().optional().allow(""),

  maxFileSizeMB: Joi.number().integer().min(1).optional().allow(null),

  allowedExtensions: Joi.alternatives()
    .try(
      Joi.array().items(Joi.string().trim().lowercase()),
      Joi.array().items(extensionCategorySchema),
    )
    .optional()
    .allow(null)
    .messages({
      "alternatives.types":
        "allowedExtensions must be an array of strings or an array of category objects.",
    }),

  maxDocumentVersions: Joi.number().integer().min(1).optional().allow(null),
}).messages({
  "object.base": "Request body must be an object.",
});

export const validateStorageUpdate = (context) => {
  return updateStorageSchema.validate(context.req.body, { abortEarly: false });
};
