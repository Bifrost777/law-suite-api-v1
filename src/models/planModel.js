import Joi from "joi";
const statusEnum = ["active", "inactive"];
/* =========================================================
   Schema Definition
   ========================================================= */

export const planSchema = Joi.object({
  name: Joi.string().trim().max(100).required().messages({
    "string.empty": "Plan name is required.",
    "string.max": "Plan name cannot exceed 100 characters.",
  }),

  description: Joi.string().trim().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),

  status: Joi.string()
    .valid(...statusEnum)
    .default("active")
    .messages({
      "any.only": `Status must be one of: ${statusEnum.join(", ")}`,
    }),

  monthly_cost: Joi.number().precision(2).min(0).required().messages({
    "number.base": "Monthly cost must be a number.",
    "number.min": "Monthly cost cannot be negative.",
  }),

  yearly_cost: Joi.number().precision(2).min(0).required().messages({
    "number.base": "Yearly cost must be a number.",
    "number.min": "Yearly cost cannot be negative.",
  }),

  permission_ids: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0",
      }),
    )
    .min(1)
    .unique()
    .required()
    .messages({
      "array.base": "Permission ids must be an array.",
      "array.min": "At least one permission is required.",
      "array.unique": "Duplicate permission ids are not allowed.",
    }),
}).messages({
  "object.base": "Request body must be an object.",
});

export const updatePlanSchema = Joi.object({
  name: Joi.string().trim().max(100).messages({
    "string.max": "Plan name cannot exceed 100 characters.",
  }),

  description: Joi.string().trim().max(500).allow("").messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),

  status: Joi.string()
    .valid(...statusEnum)
    .messages({
      "any.only": `Status must be one of: ${statusEnum.join(", ")}`,
    }),

  monthly_cost: Joi.number().precision(2).min(0).messages({
    "number.base": "Monthly cost must be a number.",
    "number.min": "Monthly cost cannot be negative.",
  }),

  yearly_cost: Joi.number().precision(2).min(0).messages({
    "number.base": "Yearly cost must be a number.",
    "number.min": "Yearly cost cannot be negative.",
  }),

  permission_ids: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0",
      }),
    )
    .min(1)
    .unique()
    .messages({
      "array.base": "Permission ids must be an array.",
      "array.min": "At least one permission is required.",
      "array.unique": "Duplicate permission ids are not allowed.",
    }),
})
  .min(1)
  .messages({
    "object.base": "Request body must be an object.",
  });
/* =========================================================
   Validator Function
   ========================================================= */
export const validatePlan = (context) => {
  return planSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdatePlan = (context) => {
  return updatePlanSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
