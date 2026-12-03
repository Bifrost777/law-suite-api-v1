import Joi from "joi";

export const createTaxSchema = Joi.object({
  rate: Joi.string()
    .optional()
    .custom((value, helpers) => {
      const cleaned = value.replace("%", "").trim();
      const num = parseFloat(cleaned);

      if (isNaN(num)) {
        return helpers.error("any.invalid");
      }

      if (num < 0 || num > 100) {
        return helpers.message("Rate must be between 0 and 100.");
      }

      return num;
    }, "Rate sanitizer")
    .messages({
      "any.invalid": "Rate must be a number.",
    }),
  type: Joi.string().trim().max(75).required().messages({
    "string.empty": "Type is required.",
  }),
}).messages({
  "object.base": "The request body should be an object.",
});

/**
 * To validate tax
 */
export const validateTaxes = (context) => {
  return createTaxSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const updateTaxSchema = Joi.object({
  rate: createTaxSchema.extract("rate"),
  type: Joi.string().trim().max(75).optional(),
}).min(1);

export const validateEditTax = (context) => {
  return updateTaxSchema.validate(context.req.body, {
    abortEarly: false,
  });
};