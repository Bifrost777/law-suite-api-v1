import Joi from "joi";

const VALID_NOTIFICATION_TYPES = [
  "task_reminder",
  "hearing_reminder",
  "case_status_update",
  "appointment_reminder",
  "document_expiry",
];

/* =========================================================
   Schema Definitions
   ========================================================= */

const createEmailTemplateSchema = Joi.object({
  type: Joi.string()
    .valid(...VALID_NOTIFICATION_TYPES)
    .required()
    .messages({
      "any.only": `Notification type must be one of: ${VALID_NOTIFICATION_TYPES.join(", ")}.`,
      "string.empty": "Notification type is required.",
      "any.required": "Notification type is required.",
    }),

  name: Joi.string().trim().max(255).required().messages({
    "string.empty": "Template name is required.",
    "any.required": "Template name is required.",
    "string.max": "Template name cannot exceed 255 characters.",
  }),

  subject: Joi.string().trim().max(500).required().messages({
    "string.empty": "Template subject is required.",
    "any.required": "Template subject is required.",
    "string.max": "Template subject cannot exceed 500 characters.",
  }),

  body: Joi.string().required().messages({
    "string.empty": "Template HTML body is required.",
    "any.required": "Template HTML body is required.",
  }),

  isEnabled: Joi.boolean().default(true).messages({
    "boolean.base": "isEnabled must be a boolean value.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

const updateEmailTemplateSchema = Joi.object({
  name: Joi.string().trim().max(255).optional().messages({
    "string.max": "Template name cannot exceed 255 characters.",
  }),

  subject: Joi.string().trim().max(500).optional().messages({
    "string.max": "Template subject cannot exceed 500 characters.",
  }),

  body: Joi.string().optional().messages({
    "string.empty": "Template HTML body cannot be empty.",
  }),

  isEnabled: Joi.boolean().optional().messages({
    "boolean.base": "isEnabled must be a boolean value.",
  }),
})
  .min(1)
  .messages({
    "object.base": "Request body must be an object.",
    "object.min": "At least one field must be provided for update.",
  });

const toggleEmailTemplateSchema = Joi.object({
  isEnabled: Joi.boolean().required().messages({
    "any.required": "isEnabled is required.",
    "boolean.base": "isEnabled must be a boolean value.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

const previewEmailTemplateSchema = Joi.object({
  type: Joi.string()
    .valid(...VALID_NOTIFICATION_TYPES)
    .optional(),

  subject: Joi.string().trim().max(500).allow("", null).optional(),

  body: Joi.string().allow("", null).optional(),

  variables: Joi.object().unknown(true).optional().messages({
    "object.base": "Variables must be an object of key-value pairs.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

const testSendEmailTemplateSchema = Joi.object({
  recipientEmail: Joi.string().email().max(255).required().messages({
    "string.empty": "Recipient email is required.",
    "string.email": "Recipient email must be a valid email address.",
    "any.required": "Recipient email is required.",
    "string.max": "Recipient email cannot exceed 255 characters.",
  }),

  variables: Joi.object().unknown(true).optional().messages({
    "object.base": "Variables must be an object of key-value pairs.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

/* =========================================================
   Validator Functions
   ========================================================= */

export const validateCreateEmailTemplate = (context) => {
  return createEmailTemplateSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdateEmailTemplate = (context) => {
  return updateEmailTemplateSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateToggleEmailTemplate = (context) => {
  return toggleEmailTemplateSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validatePreviewEmailTemplate = (context) => {
  return previewEmailTemplateSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateTestSendEmailTemplate = (context) => {
  return testSendEmailTemplateSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
