import Joi from "joi";
/* =========================================================
   Schema Definition
   ========================================================= */

const companySettingsSchema = Joi.object({
  logo: Joi.string().allow(null, "").optional(),

  favicon: Joi.string().allow(null, "").optional(),

  title: Joi.string().max(255).allow(null, "").optional(),

  timezone: Joi.string().allow(null, "").optional(),
})
  .custom((value, helpers) => {
    const hasValue = Object.values(value).some(
      (field) => field !== null && field !== undefined && field !== "",
    );

    if (!hasValue) {
      return helpers.error("object.atLeastOne");
    }

    return value;
  })
  .messages({
    "object.base": "Request body must be an object.",
    "object.atLeastOne": "At least one field must be provided.",
  });

/* =========================================================
   Validator Functions
   ========================================================= */

export const validateCompanySettings = (context) => {
  return companySettingsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateStorageUpdate = (context) => {
  return updateStorageSchema.validate(context.req.body, { abortEarly: false });
};

export const validateUpdateAllowedExtensions = (context) => {
  return updateAllowedExtensionsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
