import Joi from "joi";

export const makeOrderSchema = Joi.object({
  email: Joi.string().email().max(100).required().messages({
    "string.empty": "Email is required.",
    "string.email": "Invalid email address.",
    "any.required": "Email is required.",
  }),
  no_of_license: Joi.number().integer().min(1).required().messages({
    "number.base": "no_of_license must be a number",
    "number.min": "no_of_license must be at least 1",
    "any.required": "no_of_license is required",
  }),
  license_id: Joi.number().integer().positive().required().messages({
    "number.base": "license_id must be a number",
    "any.required": "license_id is required",
  }),
}).messages({
  "object.base": "Request body should be an object",
});

export const makePaymentSchema = Joi.object({
  razorpay_order_id: Joi.string().required().messages({
    "any.required": "razorpay_order_id is required",
  }),
  razorpay_payment_id: Joi.string().required().messages({
    "any.required": "razorpay_payment_id is required",
  }),
  razorpay_signature: Joi.string().required().messages({
    "any.required": "razorpay_signature is required",
  }),
  paymentMethod: Joi.string()
    .valid("card", "upi", "netBanking", "cash")
    .default("upi"),
  organizationId: Joi.string().uuid().optional().messages({
    "string.guid": "organizationId must be a valid UUID",
  }),
}).messages({
  "object.base": "Request body should be an object",
});

export const assignLicenseSchema = Joi.object({
  subscription_id: Joi.number().integer().positive().required().messages({
    "number.base": "subscription_id must be a number",
    "any.required": "subscription_id is required",
  }),
  user_ids: Joi.array()
    .items(Joi.string().uuid().required())
    .min(1)
    .required()
    .messages({
      "array.base": "user_ids must be an array of UUIDs",
      "array.min": "user_ids must contain at least one user ID",
      "any.required": "user_ids is required",
    }),
}).messages({
  "object.base": "Request body should be an object",
});

export const releaseLicenseSchema = Joi.object({
  user_ids: Joi.array()
    .items(Joi.string().uuid().required())
    .min(1)
    .required()
    .messages({
      "array.base": "user_ids must be an array of UUIDs",
      "array.min": "user_ids must contain at least one user ID",
      "any.required": "user_ids is required",
    }),
}).messages({
  "object.base": "Request body should be an object",
});

export const validateMakeOrder = (context) => {
  return makeOrderSchema.validate(context.req.body, { abortEarly: false });
};

export const validateMakePayment = (context) => {
  return makePaymentSchema.validate(context.req.body, { abortEarly: false });
};

export const validateAssignLicense = (context) => {
  return assignLicenseSchema.validate(context.req.body, { abortEarly: false });
};

export const validateReleaseLicense = (context) => {
  return releaseLicenseSchema.validate(context.req.body, { abortEarly: false });
};

export const renewOrderSchema = Joi.object({
  subscription_id: Joi.number().integer().positive().required().messages({
    "number.base": "subscription_id must be a number",
    "any.required": "subscription_id is required",
  }),
  license_id: Joi.number().integer().positive().optional().messages({
    "number.base": "license_id must be a number",
  }),
  period: Joi.string().valid("monthly", "yearly").optional().messages({
    "any.only": "period must be either 'monthly' or 'yearly'",
  }),
}).messages({
  "object.base": "Request body should be an object",
});

export const renewPaymentSchema = Joi.object({
  razorpay_order_id: Joi.string().required().messages({
    "any.required": "razorpay_order_id is required",
  }),
  razorpay_payment_id: Joi.string().required().messages({
    "any.required": "razorpay_payment_id is required",
  }),
  razorpay_signature: Joi.string().required().messages({
    "any.required": "razorpay_signature is required",
  }),
  paymentMethod: Joi.string()
    .valid("card", "upi", "netBanking", "cash", "bank_transfer", "cheque")
    .default("upi"),
}).messages({
  "object.base": "Request body should be an object",
});

export const adminPaymentSchema = Joi.object({
  razorpay_order_id: Joi.string().optional(),
  paymentId: Joi.number().integer().positive().optional(),
  isManual: Joi.boolean().default(false),
  razorpay_payment_id: Joi.string().when("isManual", {
    is: false,
    then: Joi.required().messages({
      "any.required": "razorpay_payment_id is required for online payment",
    }),
    otherwise: Joi.optional(),
  }),
  razorpay_signature: Joi.string().when("isManual", {
    is: false,
    then: Joi.required().messages({
      "any.required": "razorpay_signature is required for online payment",
    }),
    otherwise: Joi.optional(),
  }),
  paymentMethod: Joi.string()
    .valid("card", "upi", "netBanking", "cash", "bank_transfer", "cheque")
    .when("isManual", {
      is: true,
      then: Joi.required().messages({
        "any.required": "paymentMethod is required for manual payment",
      }),
      otherwise: Joi.optional().default("upi"),
    }),
  referenceNumber: Joi.string().when("isManual", {
    is: true,
    then: Joi.required().messages({
      "any.required": "referenceNumber is required for manual payment",
    }),
    otherwise: Joi.optional(),
  }),
  notes: Joi.string().max(500).optional(),
}).or("razorpay_order_id", "paymentId").messages({
  "object.base": "Request body should be an object",
  "object.missing": "Either razorpay_order_id or paymentId must be provided",
});

export const adminRenewOrderSchema = Joi.object({
  organizationId: Joi.string().uuid().optional(),
  tenantId: Joi.string().uuid().optional(),
  license_id: Joi.number().integer().positive().optional(),
  period: Joi.string().valid("monthly", "yearly").optional(),
}).or("organizationId", "tenantId").messages({
  "object.base": "Request body should be an object",
  "object.missing": "Either organizationId or tenantId must be provided",
});

export const validateRenewOrder = (context) => {
  return renewOrderSchema.validate(context.req.body, { abortEarly: false });
};

export const validateRenewPayment = (context) => {
  return renewPaymentSchema.validate(context.req.body, { abortEarly: false });
};

export const validateAdminPayment = (context) => {
  return adminPaymentSchema.validate(context.req.body, { abortEarly: false });
};

export const validateAdminRenewOrder = (context) => {
  return adminRenewOrderSchema.validate(context.req.body, { abortEarly: false });
};

export const validateAdminRenewPayment = (context) => {
  return adminPaymentSchema.validate(context.req.body, { abortEarly: false });
};

// ── New Multi-Subscription Schemas ──────────────────────────────────────────

export const addOrganizationLicenseSchema = Joi.object({
  organization_id: Joi.string().uuid().optional().messages({
    "string.guid": "organization_id must be a valid UUID.",
  }),
  plan: Joi.array()
    .items(
      Joi.object({
        license_id: Joi.number().integer().positive().required().messages({
          "number.base": "license_id must be a number.",
          "any.required": "license_id is required.",
        }),
        number_of_licenses: Joi.number().integer().min(1).required().messages({
          "number.base": "number_of_licenses must be a number.",
          "number.min": "number_of_licenses must be at least 1.",
          "any.required": "number_of_licenses is required.",
        }),
        period: Joi.string().valid("monthly", "yearly").required().messages({
          "any.only": "period must be either 'monthly' or 'yearly'.",
          "any.required": "period is required.",
        }),
        start_date: Joi.date().allow(null).optional(),
        end_date: Joi.date().allow(null).optional(),
      }),
    )
    .min(1)
    .required()
    .messages({
      "array.base": "plan must be an array.",
      "array.min": "plan must contain at least one item.",
      "any.required": "plan is required.",
    }),
}).messages({
  "object.base": "Request body should be an object.",
});

export const paymentOrderSchema = Joi.object({
  subscriptions: Joi.array()
    .items(
      Joi.object({
        subscription_id: Joi.number().integer().positive().required().messages({
          "number.base": "subscription_id must be a number.",
          "any.required": "subscription_id is required.",
        }),
        no_of_license: Joi.number().integer().min(1).required().messages({
          "number.base": "no_of_license must be a number.",
          "number.min": "no_of_license must be at least 1.",
          "any.required": "no_of_license is required.",
        }),
      }),
    )
    .min(1)
    .required()
    .messages({
      "array.base": "subscriptions must be an array.",
      "array.min": "subscriptions must contain at least one item.",
      "any.required": "subscriptions is required.",
    }),
}).messages({
  "object.base": "Request body should be an object.",
});

export const paymentVerifySchema = Joi.object({
  razorpay_payment_id: Joi.string().required().messages({
    "any.required": "razorpay_payment_id is required.",
  }),
  razorpay_order_id: Joi.string().required().messages({
    "any.required": "razorpay_order_id is required.",
  }),
  razorpay_signature: Joi.string().required().messages({
    "any.required": "razorpay_signature is required.",
  }),
}).messages({
  "object.base": "Request body should be an object.",
});

export const validateAddOrganizationLicense = (context) => {
  return addOrganizationLicenseSchema.validate(context.req.body, { abortEarly: false });
};

export const validatePaymentOrder = (context) => {
  return paymentOrderSchema.validate(context.req.body, { abortEarly: false });
};

export const validatePaymentVerify = (context) => {
  return paymentVerifySchema.validate(context.req.body, { abortEarly: false });
};

export const getSubscriptionUsersQuerySchema = Joi.object({
  subscription_id: Joi.number().integer().positive().required().messages({
    "number.base": "subscription_id must be a number.",
    "any.required": "subscription_id is required.",
  }),
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).optional(),
  size: Joi.number().integer().min(1).optional(),
  search: Joi.string().optional().allow(""),
}).messages({
  "object.base": "Query parameters must be an object.",
});

export const validateGetSubscriptionUsersQuery = (context) => {
  return getSubscriptionUsersQuerySchema.validate(context.req.query, { abortEarly: false });
};


