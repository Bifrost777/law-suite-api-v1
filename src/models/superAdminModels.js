import Joi from "joi";

/* =========================================================
   Schema Definition
   ========================================================= */

const validateSuperAdminSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(100).required().messages({
    "string.base": "Full name must be a string.",
    "string.empty": "Full name is required.",
    "string.min": "Full name must have at least {#limit} characters.",
    "string.max": "Full name cannot exceed {#limit} characters.",
  }),
  phone: Joi.string()
    .pattern(/^\+[1-9]\d{1,14}$/)
    .required()
    .messages({
      "string.empty": "Mobile number is required.",
      "string.pattern.base":
        "Mobile must be in international format (e.g. +919876543210).",
    }),
  email: Joi.string().email().max(100).required().messages({
    "string.empty": "Email is required.",
    "string.email": "Invalid email address.",
    "string.max": "Email cannot exceed 100 characters.",
  }),
  user_name: Joi.string()
    .lowercase()
    .trim()
    .pattern(/^[a-z0-9._-]+$/)
    .max(100)
    .required()
    .messages({
      "string.empty": "Username is required.",
      "string.pattern.base":
        "Username must be lowercase with no spaces and can only contain letters, numbers, dots, underscores, or hyphens.",
      "string.max": "Username cannot exceed 100 characters.",
    }),
  password: Joi.string().min(8).required().messages({
    "string.empty": "Password is required.",
    "string.min": "Password must be at least {#limit} characters.",
    "any.required": "Password is required.",
  }),
  confirm_password: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .messages({
      "any.only": "Passwords do not match.",
      "any.required": "Confirm password is required.",
    }),
  address: Joi.string().trim().max(250).allow("").optional(),
  city: Joi.string().trim().max(100).allow("").optional(),
  district: Joi.string().trim().max(100).allow("").optional(),
  state: Joi.string().trim().max(100).allow("").optional(),
  country: Joi.string().trim().max(100).allow("").optional(),
  pin_code: Joi.string()
    .pattern(/^\d{5,10}$/)
    .allow("", null)
    .optional()
    .messages({
      "string.pattern.base": "Pin code must be a 5-10 digit number.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

const validateUpDateSuperAdminSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(100).messages({
    "string.base": "Full name must be a string.",
    "string.min": "Full name must have at least {#limit} characters.",
    "string.max": "Full name cannot exceed {#limit} characters.",
  }),

  phone: Joi.string()
    .pattern(/^\+[1-9]\d{1,14}$/)
    .messages({
      "string.pattern.base":
        "Mobile must be in international format (e.g. +919876543210).",
    }),

  email: Joi.string().email().max(100).messages({
    "string.email": "Invalid email address.",
    "string.max": "Email cannot exceed 100 characters.",
  }),

  user_name: Joi.string()
    .lowercase()
    .trim()
    .pattern(/^[a-z0-9._-]+$/)
    .max(100)
    .messages({
      "string.pattern.base":
        "Username must be lowercase with no spaces and can only contain letters, numbers, dots, underscores, or hyphens.",
      "string.max": "Username cannot exceed 100 characters.",
    }),

  address: Joi.string().trim().max(250).allow("", null),

  city: Joi.string().trim().max(100).allow("", null),

  district: Joi.string().trim().max(100).allow("", null),

  state: Joi.string().trim().max(100).allow("", null).messages({
    "string.max": "State must have a maximum length of {#limit}",
  }),

  country: Joi.string().trim().max(100).allow("", null).messages({
    "string.max": "Country must have a maximum length of {#limit}",
  }),

  pin_code: Joi.string()
    .pattern(/^\d{5,10}$/)
    .allow("", null)
    .messages({
      "string.pattern.base": "Pin code must be a 5-10 digit number.",
    }),
})
  .min(1) // 🔥 REQUIRED → at least one field
  .messages({
    "object.min": "At least one field must be provided for update.",
    "object.base": "The request body should be an object.",
  });

/* =========================================================
   Validator Function
   ========================================================= */
export const validateSuperAdmin = (context) => {
  return validateSuperAdminSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpDateSuperAdmin = (context) => {
  return validateUpDateSuperAdminSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
