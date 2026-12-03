import Joi from "joi";

export const userSchema = Joi.object({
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
    .pattern(/^[0-9]{10}$/)
    .required()
    .messages({
      "string.pattern.base": "Phone number must be exactly 10 digits.",
      "string.empty": "Phone number is required.",
    }),

  password: Joi.string()
    .min(8)
    .max(100)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).+$/)
    .required()
    .messages({
      "string.base": "Password must be a string.",
      "string.empty": "Password is required.",
      "string.min": "Password must be at least 8 characters.",
      "string.max": "Password cannot exceed 100 characters.",
      "string.pattern.base":
        "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.",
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
  status: Joi.string()
    .valid("pending", "active", "inactive", "blocked")
    .default("pending")
    .optional()
    .messages({
      "any.only": "Status must be one of [pending, active, inactive, blocked].",
    }),
  profile_image: Joi.string()
    .optional()
    .allow("", null)
    .messages({
      "string.base": "Profile image must be a string.",
    }),
  profileImage: Joi.string()
    .optional()
    .allow("", null)
    .messages({
      "string.base": "Profile image must be a string.",
    }),
  dob: Joi.date()
    .less("now")
    .max(new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000))
    .optional()
    .messages({
      "date.base": "DOB must be a valid date.",
      "date.less": "DOB cannot be in the future.",
      "date.max": "User must be at least 18 years old.",
    }),

  gender: Joi.string()
    .valid("male", "female", "other")
    .optional()
    .allow("", null)
    .messages({
      "any.only":
        "Gender must be one of [male, female, other].",
    }),
  role_id: Joi.number()
    .integer()
    .positive()
    .required()
    .messages({
      "number.base": "Role is required.",
      "number.integer": "Invalid role selected.",
      "number.positive": "Invalid role selected.",
      "any.required": "Role is required.",
    }),
  address: Joi.string().max(255).required().messages({
    "string.empty": "Address is required.",
  }),

  city: Joi.string().max(100).required().messages({
    "string.empty": "City is required.",
  }),

  district: Joi.string().max(100).required().messages({
    "string.empty": "District is required.",
  }),

  state: Joi.string().max(100).required().messages({
    "string.empty": "State is required.",
  }),

  country: Joi.string().max(100).required().messages({
    "string.empty": "Country is required.",
  }),

  pin_code: Joi.string()
    .pattern(/^\d{6}$/)   // (India standard 6-digit PIN)
    .required()
    .messages({
      "string.pattern.base": "Pin code must be exactly 6 digits.",
      "string.empty": "Pin code is required.",
    }),

  specialization: Joi.array()
    .items(
      Joi.string().valid(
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
        "startup"
      )
    )
    .min(1)
    .required()
    .messages({
      "array.base": "Specialization must be an array.",
      "array.min": "At least one specialization is required.",
      "any.required": "Specialization is required.",
    }),

  aadhar_number: Joi.string()
    .pattern(/^\d{12}$/)
    .required()
    .messages({
      "string.pattern.base": "Aadhar number must be exactly 12 digits.",
      "string.empty": "Aadhar number is required.",
    }),
  pan_number: Joi.string()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/)
    .required()
    .messages({
      "string.pattern.base": "PAN format is invalid (e.g. ABCDE1234F).",
      "string.empty": "PAN number is required.",
    }),

  bar_council_number: Joi.string()
    .max(50)
    .required()
    .messages({
      "string.empty": "Bar Council number is required.",
    }),
  experience_years: Joi.number()
    .integer()
    .min(0)
    .max(60)
    .required()
    .messages({
      "number.base": "Experience must be a number.",
      "number.min": "Experience cannot be negative.",
      "number.max": "Experience seems invalid.",
      "any.required": "Experience years are required.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});



export const validateUser = (context) => {
  return userSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const updateUserSchema = Joi.object({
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
    "string.email": "Email must be valid",
  }),
  user_name: Joi.string().trim().min(3).max(50).messages({
    "string.base": "Username must be a string.",
    "string.empty": "Username cannot be empty.",
    "string.min": "Username must be at least 3 characters.",
    "string.max": "Username cannot exceed 50 characters.",
  }),
  phone: Joi.string()
    .trim()
    .pattern(/^[0-9]{10}$/)
    .messages({
      "string.pattern.base": "Phone number must be exactly 10 digits.",
      "string.empty": "Phone number cannot be empty.",
    }),

  password: Joi.string()
    .min(8)
    .max(100)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).+$/)
    .optional()
    .allow("", null)
    .messages({
      "string.min": "Password must be at least 8 characters.",
      "string.max": "Password cannot exceed 100 characters.",
      "string.pattern.base":
        "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.",
    }),

  confirm_password: Joi.string()
    .optional()
    .allow("", null)
    .when("password", {
      is: Joi.exist(),
      then: Joi.valid(Joi.ref("password")).required(),
    })
    .messages({
      "any.only": "Confirm password must match password.",
    }),

  status: Joi.string()
    .valid("pending", "active", "inactive", "blocked")
    .optional()
    .messages({
      "any.only": "Status must be one of [pending, active, inactive, blocked].",
    }),

  profile_image: Joi.string()
    .optional()
    .allow("", null)
    .messages({
      "string.base": "Profile image must be a string.",
    }),
  profileImage: Joi.string()
    .optional()
    .allow("", null)
    .messages({
      "string.base": "Profile image must be a string.",
    }),
  dob: Joi.date()
    .less("now")
    .max(new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000))
    .optional()
    .messages({
      "date.base": "DOB must be a valid date.",
      "date.less": "DOB cannot be in the future.",
      "date.max": "User must be at least 18 years old.",
    }),
  gender: Joi.string()
    .valid("male", "female", "other")
    .optional()
    .allow("", null)
    .messages({
      "any.only":
        "Gender must be one of [male, female, other].",
    }),
  role_id: Joi.number()
    .integer()
    .positive()
    .optional()
    .messages({
      "number.base": "Role must be a valid number.",
      "number.integer": "Invalid role selected.",
      "number.positive": "Invalid role selected.",
    }),
  address: Joi.string().max(255).optional().allow("", null).messages({
    "string.empty": "Address cannot be empty.",
  }),
  city: Joi.string().max(100).optional().allow("", null).messages({
    "string.empty": "City cannot be empty.",
  }),
  district: Joi.string().max(100).optional().allow("", null).messages({
    "string.empty": "District cannot be empty.",
  }),
  state: Joi.string().max(100).optional().allow("", null).messages({
    "string.empty": "State cannot be empty.",
  }),
  country: Joi.string().max(100).optional().allow("", null).messages({
    "string.empty": "Country cannot be empty.",
  }),
  pin_code: Joi.string()
    .pattern(/^\d{6}$/)
    .messages({
      "string.pattern.base": "Pin code must be exactly 6 digits.",
      "string.empty": "Pin code cannot be empty.",
    }),
  specialization: Joi.array()
    .items(
      Joi.string().valid(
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
        "startup"
      )
    )
    .optional()
    .min(1)
    .messages({
      "array.base": "Specialization must be an array.",
    }),
  aadhar_number: Joi.string()
    .pattern(/^\d{12}$/)
    .messages({
      "string.pattern.base": "Aadhar number must be exactly 12 digits.",
      "string.empty": "Aadhar number cannot be empty.",
    }),
  pan_number: Joi.string()
    .trim()
    .uppercase()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/)
    .messages({
      "string.pattern.base": "PAN format is invalid (e.g. ABCDE1234F).",
      "string.empty": "PAN number cannot be empty.",
    }),
  bar_council_number: Joi.string()
    .max(50).messages({
      "string.empty": "Bar Council number cannot be empty.",
    }),
  experience_years: Joi.number()
    .integer()
    .min(0)
    .max(60)
    .messages({
      "number.base": "Experience must be a number.",
      "number.min": "Experience cannot be negative.",
      "number.max": "Experience seems invalid.",
    }),

}).min(1);

export const validateEditUser = (context) => {
  return updateUserSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
