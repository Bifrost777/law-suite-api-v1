import Joi from "joi";

export const getRevenueReportQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  size: Joi.number().integer().min(1).optional(),
  sort: Joi.string().optional(),
  search: Joi.string().optional().allow(""),
  period: Joi.string()
    .valid("monthly", "quarterly", "yearly", "daily")
    .optional()
    .default("monthly"),
  from: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "from must be in YYYY-MM-DD format",
    }),
  to: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "to must be in YYYY-MM-DD format",
    }),
  fromDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "fromDate must be in YYYY-MM-DD format",
    }),
  toDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "toDate must be in YYYY-MM-DD format",
    }),
  from_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  start_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  end_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  organization_id: Joi.string().uuid().optional(),
  organizationId: Joi.string().uuid().optional(),
  license_id: Joi.number().integer().positive().optional(),
  licenseId: Joi.number().integer().positive().optional(),
}).messages({
  "object.base": "Query parameters must be an object",
});

export const validateGetRevenueReportQuery = (context) => {
  return getRevenueReportQuerySchema.validate(context.req?.query || {}, {
    abortEarly: false,
    allowUnknown: true,
  });
};

export const getClientActivityReportQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  size: Joi.number().integer().min(1).optional(),
  sort: Joi.string().optional(),
  from: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "from must be in YYYY-MM-DD format",
    }),
  to: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .messages({
      "string.pattern.base": "to must be in YYYY-MM-DD format",
    }),
  fromDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  from_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  organization_id: Joi.string().uuid().optional(),
  organizationId: Joi.string().uuid().optional(),
}).messages({
  "object.base": "Query parameters must be an object",
});

export const validateGetClientActivityReportQuery = (context) => {
  return getClientActivityReportQuerySchema.validate(context.req?.query || {}, {
    abortEarly: false,
    allowUnknown: true,
  });
};

