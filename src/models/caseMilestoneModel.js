import Joi from "joi";
import { MilestoneStatus } from "@prisma/client";

const milestoneStatuses = Object.values(MilestoneStatus);
const allowedUpdateStatuses = Object.values(MilestoneStatus).filter(
  (status) => status !== MilestoneStatus.completed,
);

/* =========================================================
   Schema Definitions
   ========================================================= */

// CREATE MILESTONE
const createMilestoneSchema = Joi.object({
  title: Joi.string().trim().min(2).max(300).required().messages({
    "string.base": "Title must be a string",
    "string.empty": "Title is required",
    "string.min": "Title must be at least 2 characters",
    "string.max": "Title must be at most 300 characters",
    "any.required": "Title is required",
  }),
  description: Joi.string()
    .trim()
    .max(2000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string",
      "string.max": "Description must be at most 2000 characters",
    }),
  due_date: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Due date must be a valid date",
    "date.format": "Due date must be in ISO format",
  }),
})
  .required()
  .messages({
    "any.required": "Request body is required",
  });

// UPDATE MILESTONE
const updateMilestoneSchema = Joi.object({
  title: Joi.string().trim().min(2).max(300).optional().messages({
    "string.base": "Title must be a string",
    "string.empty": "Title cannot be empty",
    "string.min": "Title must be at least 2 characters",
    "string.max": "Title must be at most 300 characters",
  }),
  description: Joi.string()
    .trim()
    .max(2000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string",
      "string.max": "Description must be at most 2000 characters",
    }),
  due_date: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Due date must be a valid date",
    "date.format": "Due date must be in ISO format",
  }),
  status: Joi.string()
    .valid(...allowedUpdateStatuses)
    .optional()
    .messages({
      "any.only": `Status must be one of: ${allowedUpdateStatuses.join(", ")}. Use complete endpoint to mark as completed.`,
    }),
})
  .min(1)
  .required()
  .messages({
    "object.min": "At least one field must be provided for update",
    "any.required": "Request body is required",
  });

// REORDER MILESTONE
const reorderMilestonesSchema = Joi.object({
  sort_order: Joi.number().integer().min(1).required().messages({
    "number.base": "Sort order must be a number",
    "number.integer": "Sort order must be an integer",
    "number.min": "Sort order must be at least 1",
    "any.required": "Sort order is required",
  }),
})
  .required()
  .messages({
    "object.base": "Request body must be an object",
    "any.required": "Request body is required",
  });

// PARAMS: caseId
const milestoneParamsSchema = Joi.object({
  caseId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Case ID must be a string",
    "string.uuid": "Invalid case ID format",
    "any.required": "Case ID is required",
  }),
});

// PARAMS: milestoneId
const milestoneIdParamSchema = Joi.object({
  milestoneId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Milestone ID must be a string",
    "string.uuid": "Invalid milestone ID format",
    "any.required": "Milestone ID is required",
  }),
});
// QUERY: GET milestones
const getMilestonesQuerySchema = Joi.object({
  status: Joi.string()
    .valid(...milestoneStatuses)
    .optional()
    .messages({
      "any.only": `Status must be one of: ${milestoneStatuses.join(", ")}`,
    }),

  page: Joi.number().integer().min(1).default(1).optional().messages({
    "number.base": "Page must be a number",
    "number.integer": "Page must be an integer",
    "number.min": "Page must be at least 1",
  }),

  size: Joi.number().integer().min(1).max(100).default(20).optional().messages({
    "number.base": "Size must be a number",
    "number.integer": "Size must be an integer",
    "number.min": "Size must be at least 1",
    "number.max": "Size must be at most 100",
  }),

  sort: Joi.string()
    .valid(
      "id",
      "-id",
      "milestone_number",
      "-milestone_number",
      "title",
      "-title",
      "status",
      "-status",
      "due_date",
      "-due_date",
      "completed_at",
      "-completed_at",
      "sort_order",
      "-sort_order",
      "created_at",
      "-created_at",
      "updated_at",
      "-updated_at",
    )
    .default("sort_order")
    .optional()
    .messages({
      "any.only":
        "Invalid sort field. Supported fields: id, milestone_number, title, status, due_date, completed_at, sort_order, created_at, updated_at. Prefix with '-' for descending order.",
    }),
});
/* =========================================================
   Validator Functions
   ========================================================= */

export const validateCreateMilestone = (context) => {
  return createMilestoneSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
  });
};

export const validateUpdateMilestone = (context) => {
  return updateMilestoneSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
  });
};

export const validateReorderMilestones = (context) => {
  return reorderMilestonesSchema.validate(context.req.body, {
    abortEarly: false,
    convert: true,
  });
};

export const validateMilestoneParams = (context) => {
  return milestoneParamsSchema.validate(context.req.params, {
    abortEarly: false,
    convert: true,
  });
};

export const validateMilestoneIdParam = (context) => {
  return milestoneIdParamSchema.validate(context.req.params, {
    abortEarly: false,
    convert: true,
  });
};

export const validateGetMilestonesQuery = (context) => {
  return getMilestonesQuerySchema.validate(context.req.query, {
    abortEarly: false,
    convert: true,
  });
};
