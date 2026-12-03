import Joi from "joi";

const createClientSchema = Joi.object({
  first_name: Joi.string().required().messages({
    "string.empty": "First name is required",
    "any.required": "First name is required",
  }),
  last_name: Joi.string().optional().allow(""),
  full_name: Joi.string().optional().allow(""),
  email: Joi.string().email().required().messages({
    "string.email": "Invalid email format",
    "string.empty": "Email is required",
    "any.required": "Email is required",
  }),
  user_name: Joi.string().required().messages({
    "string.empty": "Username is required",
    "any.required": "Username is required",
  }),
  phone: Joi.string().optional().allow(""),
  password: Joi.string().required().messages({
    "string.empty": "Password is required",
    "any.required": "Password is required",
  }),
  confirm_password: Joi.string()
    .required()
    .valid(Joi.ref("password"))
    .messages({
      "any.only": "Confirm password must match password",
      "string.empty": "Confirm password is required",
      "any.required": "Confirm password is required",
    }),
  role_id: Joi.number().integer().positive().required().messages({
    "number.base": "Role ID must be a number",
    "number.integer": "Role ID must be an integer",
    "number.positive": "Role ID must be a positive number",
    "any.required": "Role ID is required",
  }),
  gender: Joi.string().optional().allow(""),
  status: Joi.string()
    .valid("active", "inactive", "pending", "suspended", "banned")
    .default("active"),
  date_of_birth: Joi.date().optional().allow(null, ""),
  dob: Joi.date().optional().allow(null, ""),
  profile_image: Joi.string().optional().allow(""),
  address: Joi.string().optional().allow(""),
  city: Joi.string().optional().allow(""),
  district: Joi.string().optional().allow(""),
  state: Joi.string().optional().allow(""),
  country: Joi.string().optional().allow(""),
  pin_code: Joi.string().optional().allow(""),
  aadhar_number: Joi.string().optional().allow(""),
  pan_number: Joi.string().optional().allow(""),
  client_type: Joi.string()
    .valid("individual", "company")
    .default("individual"),
}).messages({
  "object.base": "Request body must be an object",
});

const updateClientSchema = Joi.object({
  full_name: Joi.string().optional().messages({
    "string.base": "Full name must be a valid string",
    "string.empty": "Full name cannot be empty",
  }),
  first_name: Joi.string().optional().messages({
    "string.base": "First name must be a valid string",
    "string.empty": "First name cannot be empty",
  }),
  last_name: Joi.string().optional().allow("").messages({
    "string.base": "Last name must be a valid string",
  }),
  email: Joi.string().email().optional().messages({
    "string.email": "Please provide a valid email address",
    "string.base": "Email must be a valid string",
  }),
  user_name: Joi.string().optional().messages({
    "string.base": "Username must be a valid string",
    "string.empty": "Username cannot be empty",
  }),
  phone: Joi.string().optional().allow("").messages({
    "string.base": "Phone number must be a valid string",
  }),
  role: Joi.string().optional().messages({
    "string.base": "Role must be a valid string",
  }),
  gender: Joi.string().optional().allow(""),
  status: Joi.string()
    .valid("active", "inactive", "pending", "suspended", "banned")
    .optional(),
  date_of_birth: Joi.date().optional().allow(null, ""),
  dob: Joi.date().optional().allow(null, ""),
  profile_image: Joi.string().optional().allow(""),
  address: Joi.string().optional().allow(""),
  city: Joi.string().optional().allow(""),
  district: Joi.string().optional().allow(""),
  state: Joi.string().optional().allow(""),
  country: Joi.string().optional().allow(""),
  pin_code: Joi.string().optional().allow(""),
  aadhar_number: Joi.string().optional().allow(""),
  pan_number: Joi.string().optional().allow(""),
  client_type: Joi.string().valid("individual", "company").optional().messages({
    "any.only": "Client type must be either 'individual' or 'company'",
    "string.base": "Client type must be a valid string",
  }),
})
  .min(1)
  .messages({
    "object.base": "Invalid request format",
    "object.min": "You must provide at least one field to update",
  });

const updateClientStatusSchema = Joi.object({
  status: Joi.string()
    .valid("active", "inactive", "pending", "suspended", "banned")
    .required(),
}).messages({
  "object.base": "Request body must be an object",
});

const getClientsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string().default("-createdAt"),
}).messages({
  "object.base": "Query params must be an object",
});

export const validateCreateClient = (context) => {
  return createClientSchema.validate(context.req.body, { abortEarly: false });
};

export const validateUpdateClient = (context) => {
  return updateClientSchema.validate(context.req.body, { abortEarly: false });
};

export const validateUpdateClientStatus = (context) => {
  return updateClientStatusSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateGetClients = (context) => {
  return getClientsSchema.validate(context.req.query, { abortEarly: false });
};

export const validateParamsUuId = (context) => {
  const schema = Joi.object({
    id: Joi.string().uuid().required(),
  });
  return schema.validate(context.req.params, { abortEarly: false });
};
