import Joi from "joi";

// 1. Firm-level Activity Logs Schema
const getFirmAuditLogsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string()
    .valid(
      "created_at",
      "-created_at",
      "action",
      "-action",
      "resource_type",
      "-resource_type",
      "status",
      "-status",
      "email",
      "-email",
      "user_email",
      "-user_email",
      "role",
      "-role",
      "role_name",
      "-role_name",
    )
    .default("-created_at"),
  action: Joi.string().trim().max(100),
  email: Joi.string().trim().max(255),
  search: Joi.string().trim().max(255),
  user_id: Joi.string().uuid({ version: "uuidv4" }),
  role_id: Joi.string().trim(),
  role: Joi.string().trim().max(100),
  resource_type: Joi.string().trim().max(100),
  status: Joi.string().trim().max(50),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref("from")),
});

export const validateGetFirmAuditLogs = (context) => {
  return getFirmAuditLogsSchema.validate(context.req.query, {
    abortEarly: false,
    convert: true,
  });
};

// 2. Platform Activity Logs Schema
const getPlatformAuditLogsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string()
    .valid(
      "created_at",
      "-created_at",
      "action",
      "-action",
      "resource_type",
      "-resource_type",
      "status",
      "-status",
      "email",
      "-email",
      "user_email",
      "-user_email",
    )
    .default("-created_at"),
  action: Joi.string().trim().max(100),
  email: Joi.string().trim().max(255),
  search: Joi.string().trim().max(255),
  resource_type: Joi.string().trim().max(100),
  status: Joi.string().trim().max(50),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref("from")),
});

export const validateGetPlatformAuditLogs = (context) => {
  return getPlatformAuditLogsSchema.validate(context.req.query, {
    abortEarly: false,
    convert: true,
  });
};

// 3. Access History Schema
const getAccessHistorySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string()
    .valid(
      "created_at",
      "-created_at",
      "action",
      "-action",
      "resource_type",
      "-resource_type",
      "status",
      "-status",
      "email",
      "-email",
      "user_email",
      "-user_email",
      "role",
      "-role",
      "role_name",
      "-role_name",
    )
    .default("-created_at"),
  action: Joi.string().trim().max(100),
  email: Joi.string().trim().max(255),
  search: Joi.string().trim().max(255),
  user_id: Joi.string().uuid({ version: "uuidv4" }),
  role_id: Joi.string().trim(),
  role: Joi.string().trim().max(100),
  resource_type: Joi.string().trim().max(100),
  status: Joi.string().trim().max(50),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref("from")),
});

export const validateGetAccessHistory = (context) => {
  return getAccessHistorySchema.validate(context.req.query, {
    abortEarly: false,
    convert: true,
  });
};

// 4. Employee Audit Logs Schema
const getEmployeeAuditLogsParamsSchema = Joi.object({
  employee_id: Joi.string().uuid({ version: "uuidv4" }).optional(),
});

const getEmployeeAuditLogsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  size: Joi.number().integer().min(1).max(100).default(10),
  sort: Joi.string()
    .valid(
      "created_at",
      "-created_at",
      "action",
      "-action",
      "resource_type",
      "-resource_type",
      "status",
      "-status",
      "email",
      "-email",
      "user_email",
      "-user_email",
      "role",
      "-role",
      "role_name",
      "-role_name",
    )
    .default("-created_at"),
  action: Joi.string().trim().max(100),
  email: Joi.string().trim().max(255),
  search: Joi.string().trim().max(255),
  user_id: Joi.string().uuid({ version: "uuidv4" }),
  employee_id: Joi.string().uuid({ version: "uuidv4" }),
  role_id: Joi.string().trim(),
  role: Joi.string().trim().max(100),
  resource_type: Joi.string().trim().max(100),
  status: Joi.string().trim().max(50),
  from: Joi.date().iso(),
  to: Joi.date().iso().min(Joi.ref("from")),
});

export const validateGetEmployeeAuditLogs = (context) => {
  const paramsResult = getEmployeeAuditLogsParamsSchema.validate(
    context.req.params || {},
    { abortEarly: false, convert: true },
  );
  if (paramsResult.error) return paramsResult;

  return getEmployeeAuditLogsSchema.validate(context.req.query || {}, {
    abortEarly: false,
    convert: true,
  });
};


