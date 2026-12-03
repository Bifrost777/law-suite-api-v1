import Joi from "joi";
import { CasePriority, TaskStatus } from "@prisma/client";
const priorities = Object.values(CasePriority);
const statuses = Object.values(TaskStatus);

/* =========================================================
   Validator Function
   ========================================================= */

export const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).required().messages({
    "string.base": "Task title must be a string.",
    "string.empty": "Task title is required.",
    "string.min": "Task title must be at least 3 characters.",
    "string.max": "Task title cannot exceed 200 characters.",
    "any.required": "Task title is required.",
  }),
  description: Joi.string()
    .trim()
    .max(2000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 2000 characters.",
    }),
  actual_hours: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Actual hours must be a number.",
    "number.min": "Actual hours cannot be negative.",
  }),
  completed_at: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Completed date must be a valid date.",
    "date.format": "Completed date must be a valid ISO 8601 date.",
  }),

  case_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .optional()
    .messages({
      "string.guid": "Case ID must be a valid UUID.",
    }),
  category_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .optional()
    .messages({
      "string.guid": "Category ID must be a valid UUID.",
    }),
  parent_task_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .optional()
    .messages({
      "string.guid": "Parent task ID must be a valid UUID.",
    }),

  assigned_to: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .optional()
    .messages({
      "string.guid": "Assigned user ID must be a valid UUID.",
    }),

  status: Joi.string()
    .valid(...statuses)
    .default("todo")
    .optional()
    .messages({
      "string.base": "Status must be a string.",
      "any.only": `Status must be one of: ${statuses.join(", ")}.`,
    }),

  priority: Joi.string()
    .valid(...priorities)
    .default("medium")
    .optional()
    .messages({
      "string.base": "Priority must be a string.",
      "any.only": `Priority must be one of: ${priorities.join(", ")}.`,
    }),

  progress: Joi.number()
    .integer()
    .min(0)
    .max(100)
    .default(0)
    .optional()
    .messages({
      "number.base": "Progress must be a number.",
      "number.integer": "Progress must be an integer.",
      "number.min": "Progress cannot be less than 0.",
      "number.max": "Progress cannot exceed 100.",
    }),

  start_date: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Start date must be a valid date.",
    "date.format": "Start date must be a valid ISO 8601 date.",
  }),

  due_date: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Due date must be a valid date.",
    "date.format": "Due date must be a valid ISO 8601 date.",
  }),

  estimated_hours: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Estimated hours must be a number.",
    "number.min": "Estimated hours cannot be negative.",
  }),

  billable: Joi.boolean().default(false).optional().messages({
    "boolean.base": "Billable must be true or false.",
  }),

  hourly_rate: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Hourly rate must be a number.",
    "number.min": "Hourly rate cannot be negative.",
  }),

  estimated_cost: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Estimated cost must be a number.",
    "number.min": "Estimated cost cannot be negative.",
  }),

  reminder_at: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Reminder date must be a valid date.",
    "date.format": "Reminder date must be a valid ISO 8601 date.",
  }),

  recurrence_type: Joi.string()
    .valid("daily", "weekly", "monthly", "yearly")
    .allow(null, "")
    .optional()
    .messages({
      "any.only":
        "Recurrence type must be one of: daily, weekly, monthly, yearly.",
    }),

  recurrence_rule: Joi.string()
    .trim()
    .max(500)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Recurrence rule must be a string.",
      "string.max": "Recurrence rule cannot exceed 500 characters.",
    }),

  stage: Joi.string().trim().max(100).allow("", null).optional().messages({
    "string.base": "Stage must be a string.",
    "string.max": "Stage cannot exceed 100 characters.",
  }),

  sort_order: Joi.number().integer().min(0).default(0).optional().messages({
    "number.base": "Sort order must be a number.",
    "number.integer": "Sort order must be an integer.",
    "number.min": "Sort order cannot be negative.",
  }),

  is_private: Joi.boolean().default(false).optional().messages({
    "boolean.base": "Private flag must be true or false.",
  }),

  labels: Joi.array()
    .items(Joi.string().trim().max(50))
    .default([])
    .optional()
    .messages({
      "array.base": "Labels must be an array.",
      "string.max": "Each label cannot exceed 50 characters.",
    }),

  color: Joi.string()
    .trim()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .allow("", null)
    .optional()
    .messages({
      "string.pattern.base": "Color must be a valid HEX color (e.g. #FF5722).",
    }),
  actual_cost: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Actual cost must be a number.",
    "number.min": "Actual cost cannot be negative.",
  }),
  reminder_sent: Joi.boolean().default(false).optional().messages({
    "boolean.base": "Reminder sent must be true or false.",
  }),
});

export const updateTaskSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).messages({
    "string.base": "Task title must be a string.",
    "string.empty": "Task title cannot be empty.",
    "string.min": "Task title must be at least 3 characters.",
    "string.max": "Task title cannot exceed 200 characters.",
  }),
  description: Joi.string().trim().max(2000).allow("", null).messages({
    "string.base": "Description must be a string.",
    "string.max": "Description cannot exceed 2000 characters.",
  }),
  actual_hours: Joi.number().min(0).allow(null).messages({
    "number.base": "Actual hours must be a number.",
    "number.min": "Actual hours cannot be negative.",
  }),
  completed_at: Joi.date().iso().allow(null).messages({
    "date.base": "Completed date must be a valid date.",
    "date.format": "Completed date must be a valid ISO 8601 date.",
  }),

  case_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .messages({
      "string.guid": "Case ID must be a valid UUID.",
    }),

  category_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .messages({
      "string.guid": "Category ID must be a valid UUID.",
    }),

  parent_task_id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .messages({
      "string.guid": "Parent task ID must be a valid UUID.",
    }),

  assigned_to: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null, "")
    .messages({
      "string.guid": "Assigned user ID must be a valid UUID.",
    }),
  status: Joi.string()
    .valid(...statuses)
    .messages({
      "string.base": "Status must be a string.",
      "any.only": `Status must be one of: ${statuses.join(", ")}.`,
    }),
  priority: Joi.string()
    .valid(...priorities)
    .messages({
      "string.base": "Priority must be a string.",
      "any.only": `Priority must be one of: ${priorities.join(", ")}.`,
    }),
  progress: Joi.number().integer().min(0).max(100).messages({
    "number.base": "Progress must be a number.",
    "number.integer": "Progress must be an integer.",
    "number.min": "Progress cannot be less than 0.",
    "number.max": "Progress cannot exceed 100.",
  }),
  start_date: Joi.date().iso().allow(null).messages({
    "date.base": "Start date must be a valid date.",
    "date.format": "Start date must be a valid ISO 8601 date.",
  }),

  due_date: Joi.date().iso().allow(null).messages({
    "date.base": "Due date must be a valid date.",
    "date.format": "Due date must be a valid ISO 8601 date.",
  }),
  estimated_hours: Joi.number().min(0).allow(null).messages({
    "number.base": "Estimated hours must be a number.",
    "number.min": "Estimated hours cannot be negative.",
  }),
  billable: Joi.boolean().messages({
    "boolean.base": "Billable must be true or false.",
  }),
  hourly_rate: Joi.number().min(0).allow(null).messages({
    "number.base": "Hourly rate must be a number.",
    "number.min": "Hourly rate cannot be negative.",
  }),
  estimated_cost: Joi.number().min(0).allow(null).messages({
    "number.base": "Estimated cost must be a number.",
    "number.min": "Estimated cost cannot be negative.",
  }),
  reminder_at: Joi.date().iso().allow(null).messages({
    "date.base": "Reminder date must be a valid date.",
    "date.format": "Reminder date must be a valid ISO 8601 date.",
  }),
  recurrence_type: Joi.string()
    .valid("daily", "weekly", "monthly", "yearly")
    .allow(null, "")
    .messages({
      "any.only":
        "Recurrence type must be one of: daily, weekly, monthly, yearly.",
    }),
  recurrence_rule: Joi.string().trim().max(500).allow("", null).messages({
    "string.base": "Recurrence rule must be a string.",
    "string.max": "Recurrence rule cannot exceed 500 characters.",
  }),

  stage: Joi.string().trim().max(100).allow("", null).messages({
    "string.base": "Stage must be a string.",
    "string.max": "Stage cannot exceed 100 characters.",
  }),

  sort_order: Joi.number().integer().min(0).messages({
    "number.base": "Sort order must be a number.",
    "number.integer": "Sort order must be an integer.",
    "number.min": "Sort order cannot be negative.",
  }),

  is_private: Joi.boolean().messages({
    "boolean.base": "Private flag must be true or false.",
  }),

  labels: Joi.array().items(Joi.string().trim().max(50)).messages({
    "array.base": "Labels must be an array.",
    "string.max": "Each label cannot exceed 50 characters.",
  }),

  color: Joi.string()
    .trim()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .allow("", null)
    .messages({
      "string.pattern.base": "Color must be a valid HEX color (e.g. #FF5722).",
    }),

  actual_cost: Joi.number().min(0).allow(null).messages({
    "number.base": "Actual cost must be a number.",
    "number.min": "Actual cost cannot be negative.",
  }),

  reminder_sent: Joi.boolean().messages({
    "boolean.base": "Reminder sent must be true or false.",
  }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
  });
export const createTaskCategorySchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    "string.base": "Category name must be a string.",
    "string.empty": "Category name is required.",
    "string.min": "Category name must be at least 2 characters.",
    "string.max": "Category name cannot exceed 100 characters.",
    "any.required": "Category name is required.",
  }),

  description: Joi.string()
    .trim()
    .max(500)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 500 characters.",
    }),

  color: Joi.string()
    .trim()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .allow("", null)
    .optional()
    .messages({
      "string.pattern.base": "Color must be a valid HEX color (e.g. #2563EB).",
    }),

  icon: Joi.string().trim().max(100).allow("", null).optional().messages({
    "string.base": "Icon must be a string.",
    "string.max": "Icon cannot exceed 100 characters.",
  }),
});
export const updateTaskCategorySchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).optional().messages({
    "string.base": "Category name must be a string.",
    "string.empty": "Category name cannot be empty.",
    "string.min": "Category name must be at least 2 characters.",
    "string.max": "Category name cannot exceed 100 characters.",
  }),

  description: Joi.string()
    .trim()
    .max(500)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 500 characters.",
    }),

  color: Joi.string()
    .trim()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .allow("", null)
    .optional()
    .messages({
      "string.pattern.base": "Color must be a valid HEX color (e.g. #2563EB).",
    }),

  icon: Joi.string().trim().max(100).allow("", null).optional().messages({
    "string.base": "Icon must be a string.",
    "string.max": "Icon cannot exceed 100 characters.",
  }),
}).min(1);
export const createTaskActivitySchema = Joi.object({
  comments: Joi.alternatives()
    .try(
      Joi.array().items(Joi.string().trim().min(1).max(5000)).max(20),
      Joi.string(),
    )
    .optional(),
});
export const updateTaskActivitySchema = Joi.object({
  new_comments: Joi.alternatives()
    .try(
      Joi.array().items(
        Joi.object({
          comment: Joi.string().trim().required(),
        }),
      ),
      Joi.string(),
    )
    .optional(),
  update_comments: Joi.alternatives()
    .try(
      Joi.array().items(
        Joi.object({
          id: Joi.string().uuid().required(),
          comment: Joi.string().trim().required(),
        }),
      ),
      Joi.string(),
    )
    .optional(),
  remove_comment_ids: Joi.alternatives()
    .try(Joi.array().items(Joi.string().uuid()), Joi.string())
    .optional(),
  remove_attachment_ids: Joi.alternatives()
    .try(Joi.array().items(Joi.string().uuid()), Joi.string())
    .optional(),
});
export const deleteTaskActivitySchema = Joi.object({
  comment_ids: Joi.array()
    .items(
      Joi.string().guid({
        version: ["uuidv4"],
      }),
    )
    .default([]),

  attachment_ids: Joi.array()
    .items(
      Joi.string().guid({
        version: ["uuidv4"],
      }),
    )
    .default([]),
})
  .or("comment_ids", "attachment_ids")
  .messages({
    "object.missing": "Either comment_ids or attachment_ids is required.",
  });

export const createTaskNoteSchema = Joi.object({
  title: Joi.string().trim().max(255).allow("", null).optional().messages({
    "string.base": "Title must be a string.",
    "string.max": "Title cannot exceed 255 characters.",
  }),
  content: Joi.string().trim().required().messages({
    "string.base": "Content must be a string.",
    "string.empty": "Content is required.",
    "any.required": "Content is required.",
  }),
  comments: Joi.array().items(Joi.string().trim().required()).optional(),
});

export const updateTaskNoteSchema = Joi.object({
  title: Joi.string().trim().max(255).allow("", null),
  content: Joi.string().trim().allow("", null),
}).min(1);

export const deleteTaskNoteSchema = Joi.object({
  id: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required()
    .messages({
      "string.guid": "Task ID must be a valid UUID.",
      "any.required": "Task ID is required.",
    }),
  noteId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required()
    .messages({
      "string.guid": "Note ID must be a valid UUID.",
      "any.required": "Note ID is required.",
    }),
});

export const createNoteCommentSchema = Joi.object({
  content: Joi.string().required().messages({
    "any.required": "Comment content is required",
    "string.empty": "Comment content cannot be empty",
  }),
});

/* =========================================================
   Validator Function
   ========================================================= */
export const validateCreateTask = (context) => {
  return createTaskSchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};

export const validateUpdateTask = (context) => {
  return updateTaskSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};
//-- task category
export const validateCreateTaskCategory = (context) => {
  return createTaskCategorySchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};
export const validateUpdateTaskCategory = (context) => {
  return updateTaskCategorySchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};

//--- Task Activity
export const validateCreateTaskActivity = (context) => {
  return createTaskActivitySchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};
export const validateUpdateTaskActivity = (context) => {
  return updateTaskActivitySchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};
export const validateDeleteTaskActivity = (context) => {
  return deleteTaskActivitySchema.validate(context.req.body || {}, {
    abortEarly: false,
  });
};

export const validateCreateTaskNote = (context) => {
  return createTaskNoteSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const validateUpdateTaskNote = (context) => {
  return updateTaskNoteSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const validateDeleteTaskNote = (context) => {
  return deleteTaskNoteSchema.validate(context.req?.params || {}, {
    abortEarly: false,
  });
};

export const validateCreateNoteComment = (context) => {
  return createNoteCommentSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

/* =========================================================
   Task Checklist Schemas
   ========================================================= */

export const createTaskChecklistSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required().messages({
    "string.base": "Checklist title must be a string.",
    "string.empty": "Checklist title is required.",
    "string.min": "Checklist title must be at least 1 character.",
    "string.max": "Checklist title cannot exceed 200 characters.",
    "any.required": "Checklist title is required.",
  }),
  description: Joi.string()
    .trim()
    .max(1000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 1000 characters.",
    }),
  due_date: Joi.date().iso().allow(null).optional().messages({
    "date.base": "Due date must be a valid date.",
    "date.format": "Due date must be a valid ISO 8601 date.",
  }),
});

export const updateTaskChecklistSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).messages({
    "string.base": "Checklist title must be a string.",
    "string.empty": "Checklist title cannot be empty.",
    "string.min": "Checklist title must be at least 1 character.",
    "string.max": "Checklist title cannot exceed 200 characters.",
  }),
  description: Joi.string().trim().max(1000).allow("", null).messages({
    "string.base": "Description must be a string.",
    "string.max": "Description cannot exceed 1000 characters.",
  }),
  due_date: Joi.date().iso().allow(null).messages({
    "date.base": "Due date must be a valid date.",
    "date.format": "Due date must be a valid ISO 8601 date.",
  }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
  });

export const reorderTaskChecklistSchema = Joi.object({
  sort_order: Joi.number().integer().min(1).required().messages({
    "number.base": "Sort order must be a number.",
    "number.integer": "Sort order must be an integer.",
    "number.min": "Sort order must be at least 1.",
    "any.required": "Sort order is required.",
  }),
});

/* =========================================================
   Task Checklist Validator Functions
   ========================================================= */

export const validateCreateTaskChecklist = (context) => {
  return createTaskChecklistSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const validateUpdateTaskChecklist = (context) => {
  return updateTaskChecklistSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const validateReorderTaskChecklist = (context) => {
  return reorderTaskChecklistSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

/* =========================================================
   Task Time Entry Schemas & Validators
   ========================================================= */

export const createTaskTimeEntrySchema = Joi.object({
  start_time: Joi.date().iso().required().messages({
    "date.base": "Start time must be a valid date.",
    "date.format": "Start time must be in ISO 8601 format.",
    "any.required": "Start time is required.",
  }),
  end_time: Joi.date()
    .iso()
    .min(Joi.ref("start_time"))
    .allow(null)
    .optional()
    .messages({
      "date.base": "End time must be a valid date.",
      "date.format": "End time must be in ISO 8601 format.",
      "date.min": "End time must be after start time.",
    }),
  description: Joi.string()
    .trim()
    .max(1000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 1000 characters.",
    }),
  billable: Joi.boolean().default(false).optional().messages({
    "boolean.base": "Billable must be a boolean.",
  }),
});

export const updateTaskTimeEntrySchema = Joi.object({
  start_time: Joi.date().iso().optional().messages({
    "date.base": "Start time must be a valid date.",
    "date.format": "Start time must be in ISO 8601 format.",
  }),
  end_time: Joi.date().iso().allow(null).optional().messages({
    "date.base": "End time must be a valid date.",
    "date.format": "End time must be in ISO 8601 format.",
  }),
  duration: Joi.number().integer().min(0).allow(null).optional().messages({
    "number.base": "Duration must be a number.",
    "number.integer": "Duration must be an integer.",
    "number.min": "Duration cannot be negative.",
  }),
  description: Joi.string()
    .trim()
    .max(1000)
    .allow("", null)
    .optional()
    .messages({
      "string.base": "Description must be a string.",
      "string.max": "Description cannot exceed 1000 characters.",
    }),
  billable: Joi.boolean().optional().messages({
    "boolean.base": "Billable must be a boolean.",
  }),
});

export const validateCreateTaskTimeEntry = (context) => {
  return createTaskTimeEntrySchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const validateUpdateTaskTimeEntry = (context) => {
  return updateTaskTimeEntrySchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const updateTaskNoteCommentSchema = Joi.object({
  content: Joi.string().trim().required().messages({
    "string.base": "Content must be a string.",
    "string.empty": "Content is required.",
    "any.required": "Content is required.",
  }),
});

export const validateUpdateTaskNoteComment = (context) => {
  return updateTaskNoteCommentSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};

export const createTaskNoteCommentSchema = Joi.object({
  content: Joi.string().trim().required().messages({
    "string.base": "Content must be a string.",
    "string.empty": "Content is required.",
    "any.required": "Content is required.",
  }),
});

export const validateCreateTaskNoteComment = (context) => {
  return createTaskNoteCommentSchema.validate(context.req?.body || {}, {
    abortEarly: false,
  });
};


