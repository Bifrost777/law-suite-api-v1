import Joi from "joi";

export const createLicenseSchema = Joi.object({
  name: Joi.string().trim().max(100).required().messages({
    "string.empty": "Plan name is required.",
    "string.max": "Plan name cannot exceed 100 characters.",
    "any.required": "Plan name is required.",
  }),

  description: Joi.string().trim().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),

  monthly_cost: Joi.number()
    .positive()
    .precision(2)
    .required()
    .messages({
      "number.base": "Monthly cost must be a number.",
      "number.positive": "Monthly cost must be greater than 0.",
      "any.required": "Monthly cost is required.",
    }),

  yearly_cost: Joi.number()
    .positive()
    .precision(2)
    .required()
    .messages({
      "number.base": "Yearly cost must be a number.",
      "number.positive": "Yearly cost must be greater than 0.",
      "any.required": "Yearly cost is required.",
    }),

  permission_ids: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0.",
      })
    )
    .unique()
    .min(1)
    .optional()
    .messages({
      "array.base": "Permission ids must be an array.",
      "array.unique": "Duplicate permission ids are not allowed.",
      "array.min": "At least one permission must be selected.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});


export const validateLicense = (context) => {
  return createLicenseSchema.validate(context.req.body, {
    abortEarly: false,
  });
};


export const updateLicenseSchema = Joi.object({
  name: Joi.string().trim().max(150).messages({
    "string.max": "Plan name cannot exceed 150 characters.",
  }),

  description: Joi.string().trim().allow(null, "").messages({
    "string.base": "Description must be a string.",
  }),

  monthly_cost: Joi.number()
    .positive()
    .precision(2)
    .messages({
      "number.base": "Monthly cost must be a number.",
      "number.positive": "Monthly cost must be greater than 0.",
    }),

  yearly_cost: Joi.number()
    .positive()
    .precision(2)
    .greater(Joi.ref("monthly_cost"))
    .messages({
      "number.base": "Yearly cost must be a number.",
      "number.positive": "Yearly cost must be greater than 0.",
      "number.greater": "Yearly cost must be greater than monthly cost.",
    }),

  permission_ids: Joi.array()
    .items(
      Joi.number().integer().positive().messages({
        "number.base": "Each permission id must be a number.",
        "number.integer": "Each permission id must be an integer.",
        "number.positive": "Each permission id must be greater than 0.",
      })
    )
    .unique()
    .messages({
      "array.base": "Permission ids must be an array.",
      "array.unique": "Duplicate permission ids are not allowed.",
    }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
  });


export const validateEditLicense = (context) => {
  return updateLicenseSchema.validate(context.req.body, {
    abortEarly: false,
  });
};