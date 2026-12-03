import Joi from "joi";

// =========================================================
// Specialization enum values (mirrors Prisma Specialization enum)
// =========================================================
const Specialization = [
  "criminal",
  "civil",
  "corporate",
  "family",
  "cyber",
  "taxation",
  "property",
  "labor",
  "immigration",
  "intellectual_property",
  "constitutional",
  "consumer",
  "arbitration",
  "banking",
  "insurance",
  "environmental",
  "international",
  "human_rights",
  "real_estate",
  "startup",
];

/* =========================================================
   Create User
   ========================================================= */
const createUserSchema = Joi.object({
  full_name: Joi.string().trim().max(100).required().messages({
    "string.base": "Full name must be a string.",
    "string.empty": "Full name is required.",
    "string.max": "Full name cannot exceed 100 characters.",
    "any.required": "Full name is required.",
  }),

  first_name: Joi.string().trim().max(50).optional().allow("", null).messages({
    "string.base": "First name must be a string.",
    "string.max": "First name cannot exceed 50 characters.",
  }),

  last_name: Joi.string().trim().max(50).optional().allow("", null).messages({
    "string.base": "Last name must be a string.",
    "string.max": "Last name cannot exceed 50 characters.",
  }),

  email: Joi.string().email().required().messages({
    "string.base": "Email must be a string.",
    "string.empty": "Email is required.",
    "string.email": "Email must be a valid email address.",
    "any.required": "Email is required.",
  }),

  user_name: Joi.string().trim().min(3).max(50).required().messages({
    "string.base": "Username must be a string.",
    "string.empty": "Username is required.",
    "string.min": "Username must be at least 3 characters.",
    "string.max": "Username cannot exceed 50 characters.",
    "any.required": "Username is required.",
  }),

  phone: Joi.string()
    .trim()
    .pattern(/^[0-9]{10,15}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base":
        "Phone number must contain between 10 and 15 digits.",
    }),

  gender: Joi.string()
    .valid("male", "female", "other", "prefer_not_to_say")
    .optional()
    .allow("", null)
    .messages({
      "any.only":
        "Gender must be one of [male, female, other, prefer_not_to_say].",
    }),

  password: Joi.string().min(8).max(100).required().messages({
    "string.base": "Password must be a string.",
    "string.empty": "Password is required.",
    "string.min": "Password must be at least 8 characters.",
    "string.max": "Password cannot exceed 100 characters.",
    "any.required": "Password is required.",
  }),

  confirm_password: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .messages({
      "any.only": "Confirm password must match password.",
      "any.required": "Confirm password is required.",
      "string.empty": "Confirm password is required.",
    }),

  profile_image: Joi.string().uri().optional().allow("", null).messages({
    "string.uri": "Profile image must be a valid URL.",
  }),

  bar_council_number: Joi.string()
    .trim()
    .max(50)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Bar council number cannot exceed 50 characters.",
    }),

  specialization: Joi.array()
    .items(Joi.string().valid(...Specialization))
    .default([])
    .messages({
      "any.only": "Invalid specialization selected.",
    }),

  experience_years: Joi.number().integer().min(0).max(70).optional().messages({
    "number.base": "Experience years must be a number.",
    "number.integer": "Experience years must be an integer.",
    "number.min": "Experience years cannot be negative.",
    "number.max": "Experience years cannot exceed 70.",
  }),

  address: Joi.string().max(255).optional().allow("", null),

  city: Joi.string().max(100).optional().allow("", null),

  district: Joi.string().max(100).optional().allow("", null),

  state: Joi.string().max(100).optional().allow("", null),

  country: Joi.string().max(100).optional().allow("", null),

  pin_code: Joi.string().max(20).optional().allow("", null),

  aadhar_number: Joi.string()
    .pattern(/^\d{12}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Aadhar number must contain exactly 12 digits.",
    }),

  pan_number: Joi.string()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Invalid PAN number format.",
    }),
}).messages({
  "object.base": "Request body must be a valid object.",
});

// =========================================================
// Validation Function — Create User
// =========================================================
export const createUserModel = (context) => {
  return createUserSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
    stripUnknown: true,
  });
};

/* =========================================================
   Update User — same fields, all optional, no password
   ========================================================= */
const updateUserSchema = Joi.object({
  full_name: Joi.string().trim().max(100).optional().messages({
    "string.base": "Full name must be a string.",
    "string.empty": "Full name cannot be empty.",
    "string.max": "Full name cannot exceed 100 characters.",
  }),

  first_name: Joi.string().trim().max(50).optional().allow("", null).messages({
    "string.base": "First name must be a string.",
    "string.max": "First name cannot exceed 50 characters.",
  }),

  last_name: Joi.string().trim().max(50).optional().allow("", null).messages({
    "string.base": "Last name must be a string.",
    "string.max": "Last name cannot exceed 50 characters.",
  }),

  email: Joi.string().email().optional().messages({
    "string.base": "Email must be a string.",
    "string.email": "Email must be a valid email address.",
  }),

  user_name: Joi.string().trim().min(3).max(50).optional().messages({
    "string.base": "Username must be a string.",
    "string.min": "Username must be at least 3 characters.",
    "string.max": "Username cannot exceed 50 characters.",
  }),

  phone: Joi.string()
    .trim()
    .pattern(/^[0-9]{10,15}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base":
        "Phone number must contain between 10 and 15 digits.",
    }),

  gender: Joi.string()
    .valid("male", "female", "other", "prefer_not_to_say")
    .optional()
    .allow("", null)
    .messages({
      "any.only":
        "Gender must be one of [male, female, other, prefer_not_to_say].",
    }),

  profile_image: Joi.string().uri().optional().allow("", null).messages({
    "string.uri": "Profile image must be a valid URL.",
  }),

  bar_council_number: Joi.string()
    .trim()
    .max(50)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Bar council number cannot exceed 50 characters.",
    }),

  specialization: Joi.array()
    .items(Joi.string().valid(...Specialization))
    .optional()
    .messages({
      "any.only": "Invalid specialization selected.",
    }),

  experience_years: Joi.number().integer().min(0).max(70).optional().messages({
    "number.base": "Experience years must be a number.",
    "number.integer": "Experience years must be an integer.",
    "number.min": "Experience years cannot be negative.",
    "number.max": "Experience years cannot exceed 70.",
  }),

  address: Joi.string().max(255).optional().allow("", null),

  city: Joi.string().max(100).optional().allow("", null),

  district: Joi.string().max(100).optional().allow("", null),

  state: Joi.string().max(100).optional().allow("", null),

  country: Joi.string().max(100).optional().allow("", null),

  pin_code: Joi.string().max(20).optional().allow("", null),

  aadhar_number: Joi.string()
    .pattern(/^\d{12}$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Aadhar number must contain exactly 12 digits.",
    }),

  pan_number: Joi.string()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]$/)
    .optional()
    .allow("", null)
    .messages({
      "string.pattern.base": "Invalid PAN number format.",
    }),
})
  .min(1)
  .messages({
    "object.base": "Request body must be a valid object.",
    "object.min": "You must provide at least one field to update.",
  });

// =========================================================
// Validation Function — Update User
// =========================================================
export const updateUserModel = (context) => {
  return updateUserSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
    stripUnknown: true,
  });
};

/* =========================================================
   Update Password
   ========================================================= */
const updatePasswordSchema = Joi.object({
  old_password: Joi.string().min(8).required().messages({
    "string.base": "Old password must be a string.",
    "string.empty": "Old password is required.",
    "string.min": "Old password must be at least 8 characters.",
    "any.required": "Old password is required.",
  }),

  new_password: Joi.string().min(8).max(100).required().messages({
    "string.base": "New password must be a string.",
    "string.empty": "New password is required.",
    "string.min": "New password must be at least 8 characters.",
    "string.max": "New password cannot exceed 100 characters.",
    "any.required": "New password is required.",
  }),

  confirm_new_password: Joi.string()
    .valid(Joi.ref("new_password"))
    .required()
    .messages({
      "any.only": "Confirm new password must match new password.",
      "any.required": "Confirm new password is required.",
      "string.empty": "Confirm new password is required.",
    }),
}).messages({
  "object.base": "Request body must be a valid object.",
});

// =========================================================
// Validation Function — Update Password
// =========================================================
export const updatePasswordModel = (context) => {
  return updatePasswordSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
    stripUnknown: true,
  });
};

/* =========================================================
   Params — UUID validation
   ========================================================= */
export const userIdParamSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    "string.base": "User ID must be a string.",
    "string.guid": "User ID must be a valid UUID.",
    "string.empty": "User ID is required.",
    "any.required": "User ID is required.",
  }),
});

/* =========================================================
   List Users — query params
   ========================================================= */
export const listUserSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).messages({
    "number.base": "Page must be a number.",
    "number.integer": "Page must be an integer.",
    "number.min": "Page must be at least 1.",
  }),

  size: Joi.number().integer().min(1).max(100).default(10).messages({
    "number.base": "Size must be a number.",
    "number.integer": "Size must be an integer.",
    "number.min": "Size must be at least 1.",
    "number.max": "Size cannot exceed 100.",
  }),

  sort: Joi.string().optional().messages({
    "string.base": "Sort must be a string.",
  }),

  status: Joi.string()
    .valid("pending", "active", "inactive", "suspended", "banned")
    .optional()
    .messages({
      "string.base": "Status must be a string.",
      "any.only":
        "Status must be one of [pending, active, inactive, suspended, banned].",
    }),

  search: Joi.string().trim().optional().allow("").messages({
    "string.base": "Search must be a string.",
  }),

  isClient: Joi.boolean().optional().messages({
    "boolean.base": "isClient must be a boolean.",
  }),
});

/* =========================================================
   Assign Role
   ========================================================= */
export const assignRoleSchema = Joi.object({
  roleId: Joi.string().uuid().required().messages({
    "string.base": "Role ID must be a string.",
    "string.guid": "Role ID must be a valid UUID.",
    "string.empty": "Role ID is required.",
    "any.required": "Role ID is required.",
  }),
});

/*
 * Update User Status
 */
export const updateUserStatusSchema = Joi.object({
  status: Joi.string()
    .valid("active", "pending", "suspended", "banned", "inactive")
    .messages({
      "any.only":
        "Status must be one of [active, pending, suspended, banned, inactive].",
      "string.base": "Status must be a string.",
    }),
});
