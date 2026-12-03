import Joi from "joi";


export const createRoleSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "Role name is required.",
    "string.min": "Role name must be at least 2 characters.",
    "string.max": "Role name cannot exceed 100 characters.",
  }),

  organizationId: Joi.string().uuid().allow(null).optional().messages({
    "string.guid": "Invalid organization ID.",
  }),

  license_id: Joi.number().integer().positive().optional().messages({
    "number.base": "License ID must be a number.",
    "number.integer": "License ID must be an integer.",
  }),
  permissions: Joi.array().optional().items(
    Joi.number().integer().positive().messages({
      "number.base": "Each permission id must be a number.",
      "number.integer": "Each permission id must be an integer.",
      "number.positive": "Each permission id must be greater than 0.",
    }),
  ).messages({
    "array.base": "Permissions must be an array of permission ids.",
  }),
  isGlobal: Joi.boolean().optional().messages({
    "boolean.base": "isGlobal must be true or false.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});



export const validateRole = (context) => {
  return createRoleSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const updateRoleSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).messages({
    "string.min": "Role name must be at least 2 characters.",
    "string.max": "Role name cannot exceed 100 characters.",
  }),

  organizationId: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid organization ID.",
  }),

  license_id: Joi.number().integer().positive().allow(null).messages({
    "number.base": "License ID must be a number.",
    "number.integer": "License ID must be an integer.",
    "number.positive": "License ID must be greater than 0.",
  }),

  permissions: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0.",
      })
    )
    .optional()
    .messages({
      "array.base": "Permissions must be an array of permission ids.",
    }),

  isGlobal: Joi.boolean().messages({
    "boolean.base": "isGlobal must be true or false.",
  }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
    "object.base": "Request body must be an object.",
  });

export const validateUpdateRole = (context) => {
  return updateRoleSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const assignPermissionsSchema = Joi.object({
  permission_ids: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0.",
      }),
    )
    .min(1)
    .unique()
    .required()
    .messages({
      "array.base": "Permission ids must be an array.",
      "array.min": "At least one permission is required.",
      "array.unique": "Duplicate permission ids are not allowed.",
      "any.required": "Permission ids are required.",
    }),
}).messages({
  "object.base": "Request body must be an object.",
});



export const validateAssignPermissions = (context) => {
  return assignPermissionsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};