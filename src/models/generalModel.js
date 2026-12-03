import Joi from "joi";
/* =========================================================
   Schema Definition
   ========================================================= */

const validateParamsUuIdSchema = Joi.object({
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " ID is required",
  }),
});

const validateParamsIdSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    "number.base": "Params ID must be a number.",
    "number.integer": "Params ID must be an integer.",
    "number.positive": "Params ID must be a positive number.",
    "any.required": "Params ID is required.",
  }),
});

/* =========================================================
   Validator Function
   ========================================================= */

// to check uuid
export const validateParamsUuId = (context) => {
  return validateParamsUuIdSchema.validate(context.req?.params || {}, {
    abortEarly: false,
    convert: true,
  });
};

//to check id ( int)
export const validateParamsId = (context) => {
  return validateParamsIdSchema.validate(context.req.params, {
    abortEarly: false,
    convert: true,
  });
};
