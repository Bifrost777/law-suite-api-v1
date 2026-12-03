import Joi from "joi";

export const productivityQuerySchema = Joi.object({
  fromDate: Joi.date().iso().optional().messages({
    "date.format": "fromDate must be a valid ISO date string (YYYY-MM-DD).",
  }),
  toDate: Joi.date().iso().optional().messages({
    "date.format": "toDate must be a valid ISO date string (YYYY-MM-DD).",
  }),
  start: Joi.date().iso().optional().messages({
    "date.format": "start must be a valid ISO date string (YYYY-MM-DD).",
  }),
  end: Joi.date().iso().optional().messages({
    "date.format": "end must be a valid ISO date string (YYYY-MM-DD).",
  }),
  userId: Joi.string().uuid({ version: "uuidv4" }).optional().messages({
    "string.guid": "userId must be a valid UUID.",
  }),
  user_id: Joi.string().uuid({ version: "uuidv4" }).optional().messages({
    "string.guid": "user_id must be a valid UUID.",
  }),
});

export const validateProductivityQuery = (context) => {
  return productivityQuerySchema.validate(context.req.query, { abortEarly: false });
};

export const validateUserParamsId = (context) => {
  return Joi.object({
    userId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
      "string.guid": "userId must be a valid UUID.",
      "any.required": "userId is required.",
    }),
  }).validate(context.req.params, { abortEarly: false, convert: true });
};

