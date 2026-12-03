import Joi from "joi";

export const validateInitiateRegistrationSchema = Joi.object({
  tenantName: Joi.string().trim().max(100).required().messages({
    "string.empty": "Tenant name is required.",
    "string.max": "Tenant name cannot exceed 100 characters.",
    "any.required": "Tenant name is required.",
  }),

  address: Joi.string().max(500).optional().messages({
    "string.max": "Address cannot exceed 500 characters.",
  }),

  city: Joi.string().max(100).optional().messages({
    "string.max": "City cannot exceed 100 characters.",
  }),

  district: Joi.string().max(100).optional().messages({
    "string.max": "District cannot exceed 100 characters.",
  }),

  state: Joi.string().max(100).optional().messages({
    "string.max": "State cannot exceed 100 characters.",
  }),

  country: Joi.string().max(100).optional().messages({
    "string.max": "Country cannot exceed 100 characters.",
  }),

  pinCode: Joi.string().max(20).optional().messages({
    "string.max": "Pin code cannot exceed 20 characters.",
  }),

  domain: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "Domain cannot exceed 100 characters.",
  }),

  phone: Joi.string()
    .pattern(/^\+[1-9]\d{1,14}$/)
    .required()
    .messages({
      "string.empty": "Mobile number is required.",
      "any.required": "Mobile number is required.",
      "string.pattern.base":
        "Mobile must be in international format (e.g. +919876543210).",
    }),

  email: Joi.string().email().max(100).required().messages({
    "string.empty": "Email is required.",
    "any.required": "Email is required.",
    "string.email": "Invalid email address.",
    "string.max": "Email cannot exceed 100 characters.",
  }),

  firstName: Joi.string().trim().min(1).max(50).required().messages({
    "string.empty": "First name is required.",
    "string.min": "First name is required.",
    "string.max": "First name cannot exceed 50 characters.",
    "any.required": "First name is required.",
  }),

  lastName: Joi.string().trim().min(1).max(50).required().messages({
    "string.empty": "Last name is required.",
    "string.min": "Last name is required.",
    "string.max": "Last name cannot exceed 50 characters.",
    "any.required": "Last name is required.",
  }),

  userName: Joi.string()
    .lowercase()
    .trim()
    .pattern(/^[a-z0-9.*-]+$/)
    .max(100)
    .required()
    .messages({
      "string.empty": "Username is required.",
      "any.required": "Username is required.",
      "string.pattern.base":
        "Username can contain only lowercase letters, numbers, '.', '*' and '-'.",
      "string.max": "Username cannot exceed 100 characters.",
    }),

  password: Joi.string().min(8).required().messages({
    "string.empty": "Password is required.",
    "any.required": "Password is required.",
    "string.min": "Password must be at least 8 characters.",
  }),

  confirmPassword: Joi.string().valid(Joi.ref("password")).required().messages({
    "string.empty": "Confirm password is required.",
    "any.required": "Confirm password is required.",
    "any.only": "Passwords must match.",
  }),

  plan: Joi.array()
    .items(
      Joi.object({
        licenseId: Joi.number().integer().positive().required().messages({
          "number.base": "License ID must be a number.",
          "number.integer": "License ID must be an integer.",
          "number.positive": "License ID must be a positive number.",
          "any.required": "License ID is required.",
        }),

        numberOfLicenses: Joi.number().integer().min(1).required().messages({
          "number.base": "Number of licenses must be a number.",
          "number.integer": "Number of licenses must be an integer.",
          "number.min": "Number of licenses must be at least 1.",
          "any.required": "Number of licenses is required.",
        }),

        period: Joi.string().valid("monthly", "yearly").required().messages({
          "string.base": "Period must be a string.",
          "any.only": "Period must be either 'monthly' or 'yearly'.",
          "any.required": "Period is required.",
        }),
      }),
    )
    .min(1)
    .max(10)
    .custom((value, helpers) => {
      const ids = value.map((item) => item.licenseId);
      const uniqueIds = new Set(ids);

      if (uniqueIds.size !== ids.length) {
        return helpers.error("array.unique");
      }

      return value;
    })
    .required()
    .messages({
      "array.base": "Plan must be an array.",
      "array.min": "At least one plan is required.",
      "array.max": "Maximum 10 plans allowed.",
      "array.unique": "Duplicate license IDs are not allowed.",
      "any.required": "Plan is required.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateResendRegistrationOtpSchema = Joi.object({
  email: Joi.string().email().required(),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateRegisterTenantSchema = Joi.object({
  email: Joi.string().email().max(100).required().messages({
    "string.empty": "Email is required.",
    "string.email": "Invalid email address.",
    "string.max": "Email cannot exceed 100 characters.",
  }),
  otp: Joi.string()
    .length(6)
    .pattern(/^[0-9]{6}$/)
    .required()
    .messages({
      "string.empty": "OTP is required",
      "string.length": "OTP must be 6 digits",
      "string.pattern.base": "OTP must be a valid 6-digit number",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateUpdateTenantSchema = Joi.object({
  name: Joi.string().min(2).max(100).messages({
    "string.base": "Name must be a string",
    "string.min": "Name must have a minimum length of {#limit}",
    "string.max": "Name must have a maximum length of {#limit}",
  }),
  description: Joi.string().max(500).messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),
}).messages({
  "object.min": "At least one field must be provided for update",
  "object.base": "The request body should be an object.",
});

export const validateGetTenantsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string().default("-createdAt"),
  status: Joi.string().valid("active", "inactive").optional(),
});

export const validateUpdateUserSchema = Joi.object({
  fullName: Joi.string().min(2).max(100).messages({
    "string.base": "Full name must be a string",
    "string.min": "Full name must have a minimum length of {#limit}",
    "string.max": "Full name must have a maximum length of {#limit}",
  }),
  phone: Joi.string()
    .pattern(/^\+[1-9]\d{1,14}$/)
    .messages({
      "string.pattern.base":
        "Mobile must be in international format (e.g. +919876543210)",
    }),
  email: Joi.string().email().max(100).messages({
    "string.email": "Invalid email address.",
    "string.max": "Email cannot exceed 100 characters.",
  }),
  userName: Joi.string()
    .lowercase()
    .trim()
    .regex(/^[a-z0-9._-]+$/)
    .max(100)
    .messages({
      "string.pattern.base":
        "Username must be lowercase with no spaces and can only contain letters, numbers, dots, underscores, or hyphens.",
      "string.max": "Username cannot exceed 100 characters.",
    }),
}).messages({
  "object.min": "At least one field must be provided for update",
  "object.base": "The request body should be an object.",
});

export const validateUserStatusSchema = Joi.object({
  status: Joi.string()
    .valid("active", "pending", "suspended", "banned")
    .required(),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateInitiateRegistration = (context) => {
  return validateInitiateRegistrationSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
export const validateResendRegistrationOtp = (context) => {
  return validateResendRegistrationOtpSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateRegisterTenant = (context) => {
  return validateRegisterTenantSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdateTenant = (context) => {
  return validateUpdateTenantSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateGetTenants = (context) => {
  return validateGetTenantsSchema.validate(context.req.query, {
    abortEarly: false,
  });
};

export const validateUpdateUser = (context) => {
  return validateUpdateUserSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUserStatus = (context) => {
  return validateUserStatusSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateCreateTenantByAdmin = (context) => {
  return validateInitiateRegistrationSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdateOrganizationDetailsSchema = Joi.object({
  name: Joi.string().trim().max(100).optional().messages({
    "string.max": "Organization name cannot exceed 100 characters.",
  }),
  description: Joi.string().max(500).allow("", null).optional().messages({
    "string.max": "Description cannot exceed 500 characters.",
  }),
  domain: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "Domain cannot exceed 100 characters.",
  }),
  address: Joi.string().max(500).allow("", null).optional().messages({
    "string.max": "Address cannot exceed 500 characters.",
  }),
  city: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "City cannot exceed 100 characters.",
  }),
  district: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "District cannot exceed 100 characters.",
  }),
  state: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "State cannot exceed 100 characters.",
  }),
  country: Joi.string().max(100).allow("", null).optional().messages({
    "string.max": "Country cannot exceed 100 characters.",
  }),
  pinCode: Joi.string().max(20).allow("", null).optional().messages({
    "string.max": "Pin code cannot exceed 20 characters.",
  }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
    "object.base": "The request body should be an object.",
  });

export const validateUpdateOrganizationDetails = (context) => {
  return validateUpdateOrganizationDetailsSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

