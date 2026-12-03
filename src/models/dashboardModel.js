import Joi from "joi";

export const getDashboardQuerySchema = Joi.object({
  from_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "from_date must be in YYYY-MM-DD format",
    }),
  to_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "to_date must be in YYYY-MM-DD format",
    }),
  from: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  start_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  end_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  range: Joi.string().optional(),
  preset: Joi.string().optional(),
  period: Joi.string().optional(),
}).messages({
  "object.base": "Query parameters must be an object",
});

export const validateDashboardQuery = (context) => {
  return getDashboardQuerySchema.validate(context.req?.query || {}, {
    abortEarly: false,
    allowUnknown: true,
  });
};
