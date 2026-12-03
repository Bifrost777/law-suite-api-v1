import Joi from "joi";
/* =========================================================
   Schema Definition
   ========================================================= */

export const createPermissionSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Permission name is required.",
    "string.min": "Permission name must be at least 2 characters.",
    "string.max": "Permission name cannot exceed 100 characters.",
  }),

  slug: Joi.string()
    .trim()
    .max(100)
    .optional()
    .messages({
      "string.max": "Slug cannot exceed 100 characters.",
    }),

  description: Joi.string().trim().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

/* =========================================================
   Validator Functions
   ========================================================= */

export const validateCreatePermission = (context) => {
  return createPermissionSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const listPermissionSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(50),
  sort: Joi.string(),
  status: Joi.string(),
});
