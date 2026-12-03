import Joi from "joi";
/* =========================================================
   Schema Definition
   ========================================================= */

export const validateInitiateAuthCheckSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164 format
      if (!isEmail && !isMobile) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Email or Mobile Validator")
    .messages({
      "any.required": "Email or mobile number is required.",
      "any.invalid":
        "Must be a valid email or mobile in international format (e.g. +919876543210).",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateGetTokenSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164
      const isUsername = /^[a-zA-Z][a-zA-Z0-9_]{2,29}$/.test(value);

      if (!isEmail && !isMobile && !isUsername) {
        return helpers.error("any.invalid");
      }

      return value;
    }, "Email, Mobile, or Username Validator")
    .messages({
      "any.required": "Email, username, or mobile number is required.",
      "any.invalid":
        "Must be a valid email, international mobile (+919876543210), or username (3–30 chars, letters/numbers/_).",
    }),
  password: Joi.string().min(8).required().messages({
    "string.empty": "Password is required.",
    "string.min": "Password must be at least 8 characters.",
  }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateInitiateOtpLoginSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164 format
      if (!isEmail && !isMobile) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Email or Mobile Validator")
    .messages({
      "any.required": "Email or mobile number is required.",
      "any.invalid":
        "Must be a valid email or mobile in international format (e.g. +919876543210).",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateOtpLoginSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164 format
      if (!isEmail && !isMobile) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Email or Mobile Validator")
    .messages({
      "any.required": "Email or mobile number is required.",
      "any.invalid":
        "Must be a valid email or mobile in international format (e.g. +919876543210).",
    }),
  otp: Joi.string()
    .length(6)
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      "string.empty": "OTP is required.",
      "string.length": "OTP must be exactly 6 digits.",
      "string.pattern.base": "OTP must be numeric.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

const validateVerifyForgotPasswordOtpSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164 format
      if (!isEmail && !isMobile) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Email or Mobile Validator")
    .messages({
      "any.required": "Email or mobile number is required.",
      "any.invalid":
        "Must be a valid email or mobile in international format (e.g. +919876543210).",
    }),
  otp: Joi.string()
    .length(6)
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      "string.empty": "OTP is required.",
      "string.length": "OTP must be exactly 6 digits.",
      "string.pattern.base": "OTP must be numeric.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateForgotPasswordSchema = Joi.object({
  identifier: Joi.string()
    .required()
    .custom((value, helpers) => {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
      const isMobile = /^\+[1-9]\d{1,14}$/.test(value); // E.164 format
      if (!isEmail && !isMobile) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Email or Mobile Validator")
    .messages({
      "any.required": "Email or mobile number is required.",
      "any.invalid":
        "Must be a valid email or mobile in international format (e.g. +919876543210).",
    }),
  password: Joi.string().min(8).required().messages({
    "string.empty": "Password is required",
    "string.min": "Password must be at least 8 characters",
  }),
  confirm_password: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .messages({
      "any.only": "Passwords must match",
      "string.empty": "Confirm password is required",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateInitiateEmailVerificationSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.empty": "Email is required.",
      "string.email": "Must be a valid email address.",
      "any.required": "Email is required.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

export const validateVerifyEmailOtpSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.empty": "Email is required.",
      "string.email": "Must be a valid email address.",
      "any.required": "Email is required.",
    }),
  otp: Joi.string()
    .length(6)
    .pattern(/^\d{6}$/)
    .required()
    .messages({
      "string.empty": "OTP is required.",
      "string.length": "OTP must be exactly 6 digits.",
      "string.pattern.base": "OTP must be numeric.",
    }),
}).messages({
  "object.base": "The request body should be an object.",
});

/* =========================================================
   Validator Function
   ========================================================= */
export const validateInitiateAuthCheck = (context) => {
  return validateInitiateAuthCheckSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateGetToken = (context) => {
  return validateGetTokenSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateInitiateOtpLogin = (context) => {
  return validateInitiateOtpLoginSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateOtpLogin = (context) => {
  return validateOtpLoginSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateInitiateForgotPassword = (context) => {
  return validateInitiateAuthCheckSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateVerifyForgotPasswordOtp = (context) => {
  return validateVerifyForgotPasswordOtpSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateForgotPassword = (context) => {
  return validateForgotPasswordSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateInitiateEmailVerification = (context) => {
  return validateInitiateEmailVerificationSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateVerifyEmailOtp = (context) => {
  return validateVerifyEmailOtpSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
