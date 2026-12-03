import Joi from "joi";

/* =========================================================
   Schema Definitions
   ========================================================= */

const createEmailSettingsSchema = Joi.object({
  host: Joi.string().trim().max(255).required().messages({
    "string.empty": "SMTP host is required.",
    "any.required": "SMTP host is required.",
    "string.max": "SMTP host cannot exceed 255 characters.",
  }),

  port: Joi.number().integer().min(1).max(65535).required().messages({
    "number.base": "SMTP port must be a number.",
    "number.integer": "SMTP port must be an integer.",
    "number.min": "SMTP port must be at least 1.",
    "number.max": "SMTP port cannot exceed 65535.",
    "any.required": "SMTP port is required.",
  }),

  username: Joi.string().trim().max(255).required().messages({
    "string.empty": "SMTP username is required.",
    "any.required": "SMTP username is required.",
    "string.max": "SMTP username cannot exceed 255 characters.",
  }),

  password: Joi.string().max(500).required().messages({
    "string.empty": "SMTP password is required.",
    "any.required": "SMTP password is required.",
    "string.max": "SMTP password cannot exceed 500 characters.",
  }),

  encryption: Joi.string()
    .valid("TLS", "SSL", "NONE")
    .default("TLS")
    .messages({
      "any.only": "Encryption must be one of: TLS, SSL, NONE.",
    }),

  fromEmail: Joi.string().email().max(255).required().messages({
    "string.empty": "From email is required.",
    "string.email": "From email must be a valid email address.",
    "any.required": "From email is required.",
    "string.max": "From email cannot exceed 255 characters.",
  }),

  fromName: Joi.string().trim().max(255).allow(null, "").optional().messages({
    "string.max": "From name cannot exceed 255 characters.",
  }),

  replyTo: Joi.string().email().max(255).allow(null, "").optional().messages({
    "string.email": "Reply-to must be a valid email address.",
    "string.max": "Reply-to cannot exceed 255 characters.",
  }),

  isEnabled: Joi.boolean().default(true).messages({
    "boolean.base": "isEnabled must be a boolean value.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

const updateEmailSettingsSchema = Joi.object({
  host: Joi.string().trim().max(255).optional().messages({
    "string.max": "SMTP host cannot exceed 255 characters.",
  }),

  port: Joi.number().integer().min(1).max(65535).optional().messages({
    "number.base": "SMTP port must be a number.",
    "number.integer": "SMTP port must be an integer.",
    "number.min": "SMTP port must be at least 1.",
    "number.max": "SMTP port cannot exceed 65535.",
  }),

  username: Joi.string().trim().max(255).optional().messages({
    "string.max": "SMTP username cannot exceed 255 characters.",
  }),

  password: Joi.string().max(500).allow(null, "").optional().messages({
    "string.max": "SMTP password cannot exceed 500 characters.",
  }),

  encryption: Joi.string()
    .valid("TLS", "SSL", "NONE")
    .optional()
    .messages({
      "any.only": "Encryption must be one of: TLS, SSL, NONE.",
    }),

  fromEmail: Joi.string().email().max(255).optional().messages({
    "string.email": "From email must be a valid email address.",
    "string.max": "From email cannot exceed 255 characters.",
  }),

  fromName: Joi.string().trim().max(255).allow(null, "").optional().messages({
    "string.max": "From name cannot exceed 255 characters.",
  }),

  replyTo: Joi.string().email().max(255).allow(null, "").optional().messages({
    "string.email": "Reply-to must be a valid email address.",
    "string.max": "Reply-to cannot exceed 255 characters.",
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

const testEmailSettingsSchema = Joi.object({
  host: Joi.string().trim().max(255).required().messages({
    "string.empty": "SMTP host is required.",
    "any.required": "SMTP host is required.",
  }),

  port: Joi.number().integer().min(1).max(65535).required().messages({
    "number.base": "SMTP port must be a number.",
    "any.required": "SMTP port is required.",
  }),

  username: Joi.string().trim().max(255).required().messages({
    "string.empty": "SMTP username is required.",
    "any.required": "SMTP username is required.",
  }),

  password: Joi.string().max(500).required().messages({
    "string.empty": "SMTP password is required.",
    "any.required": "SMTP password is required.",
  }),

  encryption: Joi.string()
    .valid("TLS", "SSL", "NONE")
    .default("TLS")
    .messages({
      "any.only": "Encryption must be one of: TLS, SSL, NONE.",
    }),

  fromEmail: Joi.string().email().max(255).required().messages({
    "string.empty": "From email is required.",
    "string.email": "From email must be a valid email address.",
    "any.required": "From email is required.",
  }),

  recipientEmail: Joi.string().email().max(255).required().messages({
    "string.empty": "Recipient email is required.",
    "string.email": "Recipient email must be a valid email address.",
    "any.required": "Recipient email is required.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

/* =========================================================
   Validator Functions
   ========================================================= */

export const validateCreateEmailSettings = (context) => {
  return createEmailSettingsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdateEmailSettings = (context) => {
  return updateEmailSettingsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateSaveEmailSettings = (context) => {
  return createEmailSettingsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateTestEmailSettings = (context) => {
  return testEmailSettingsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

