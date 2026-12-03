import Joi from "joi";
import {
  CaseType,
  CaseCategory,
  CasePriority,
  CaseStatus,
  DocumentType,
  HearingStatus,
  HearingType,
  NoteType,
  AppointmentStatus,
  AppointmentType,
} from "@prisma/client";

const caseTypes = Object.values(CaseType);
const caseCategories = Object.values(CaseCategory);
const priorities = Object.values(CasePriority);
const caseStatuses = Object.values(CaseStatus);
const documentTypes = Object.values(DocumentType);
const hearingStatuses = Object.values(HearingStatus);
const hearingTypes = Object.values(HearingType);

const statuses = [
  "open",
  "pending",
  "in_progress",
  "on_hold",
  "closed",
  "transferred",
  "rejected",
];

const allowedMimeTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "application/zip",
  "application/x-rar-compressed",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
//constants  use in upcoming features or  removed  completely
// const hearingStatuses = Object.values(HearingStatus);
// const noteTypes = Object.values(NoteType);
// const appointmentTypes = Object.values(AppointmentType);
// const appointmentStatuses = Object.values(AppointmentStatus);

/* =========================================================
   Schema Definition
   ========================================================= */
// CREATE CASE
export const createCasesSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).required().messages({
    "string.empty": "Title is required.",
    "string.min": "Title must be at least 3 characters.",
    "string.max": "Title cannot exceed 200 characters.",
    "any.required": "Title is required.",
  }),

  case_type: Joi.string()
    .valid(...caseTypes)
    .required()
    .messages({
      "any.only": "Invalid Case Type selected.",
      "any.required": "Case Type is required.",
      "string.empty": "Case Type is required.",
    }),

  case_category: Joi.string()
    .valid(...caseCategories)
    .optional()
    .messages({
      "any.only": "Invalid Case Category selected.",
    }),

  priority: Joi.string()
    .valid(...priorities)
    .default("medium")
    .messages({
      "any.only": "Invalid Priority selected.",
    }),

  status: Joi.string()
    .valid(...caseStatuses)
    .default("draft"),

  description: Joi.string().trim().max(2000).allow("").optional().messages({
    "string.max": "Description cannot exceed 2000 characters.",
  }),

  court_name: Joi.string().trim().max(100).allow("").optional().messages({
    "string.max": "Court Name cannot exceed 100 characters.",
  }),

  court_number: Joi.string().trim().max(50).allow("").optional().messages({
    "string.max": "Court Number cannot exceed 50 characters.",
  }),
  court_room: Joi.string().trim().max(100).allow("").optional().messages({
    "string.max": "Court Name cannot exceed 100 characters.",
  }),
  bench_name: Joi.string().trim().max(100).allow("").optional().messages({
    "string.max": "Court Name cannot exceed 100 characters.",
  }),

  judge_name: Joi.string().trim().max(100).allow("").optional().messages({
    "string.max": "Judge Name cannot exceed 100 characters.",
  }),

  filing_date: Joi.date().iso().optional().messages({
    "date.base": "Invalid Filing Date.",
    "date.format": "Filing Date must be a valid ISO date.",
  }),

  next_hearing_date: Joi.date()
    .iso()
    .greater(Joi.ref("filing_date"))
    .optional()
    .messages({
      "date.base": "Invalid Next Hearing Date.",
      "date.greater": "Next Hearing Date must be later than Filing Date.",
    }),

  closed_date: Joi.date().iso().optional().messages({
    "date.base": "Invalid Closed Date.",
  }),

  case_value: Joi.number().precision(2).positive().optional().messages({
    "number.base": "Case Value must be a valid number.",
    "number.positive": "Case Value must be greater than zero.",
  }),

  opposite_party_name: Joi.string()
    .trim()
    .max(150)
    .allow("")
    .optional()
    .messages({
      "string.max": "Opposite Party Name cannot exceed 150 characters.",
    }),

  opposite_party_advocate: Joi.string()
    .trim()
    .max(150)
    .allow("")
    .optional()
    .messages({
      "string.max": "Opposite Party Advocate cannot exceed 150 characters.",
    }),

  remarks: Joi.string().trim().max(1000).allow("").optional().messages({
    "string.max": "Remarks cannot exceed 1000 characters.",
  }),
  client_id: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid Client selected.",
  }),
  assigned_to: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid Assigned User selected.",
  }),
  organizationId: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid organization ID.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});
// UPDATE CASE
export const updateCaseSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).messages({
    "string.min": "Title must be at least 3 characters.",
    "string.max": "Title cannot exceed 200 characters.",
  }),

  case_type: Joi.string()
    .valid(...caseTypes)
    .messages({
      "any.only": "Invalid Case Type selected.",
    }),

  case_category: Joi.string()
    .valid(...caseCategories)
    .messages({
      "any.only": "Invalid Case Category selected.",
    }),

  priority: Joi.string()
    .valid(...priorities)
    .messages({
      "any.only": "Invalid Priority selected.",
    }),

  status: Joi.string()
    .valid(...caseStatuses)
    .messages({
      "any.only": "Invalid Status selected.",
    }),

  description: Joi.string().trim().max(2000).allow("").messages({
    "string.max": "Description cannot exceed 2000 characters.",
  }),

  court_name: Joi.string().trim().max(100).allow("").messages({
    "string.max": "Court Name cannot exceed 100 characters.",
  }),

  court_number: Joi.string().trim().max(50).allow("").messages({
    "string.max": "Court Number cannot exceed 50 characters.",
  }),

  judge_name: Joi.string().trim().max(100).allow("").messages({
    "string.max": "Judge Name cannot exceed 100 characters.",
  }),

  filing_date: Joi.date().iso().messages({
    "date.base": "Invalid Filing Date.",
    "date.format": "Filing Date must be a valid ISO date.",
  }),

  next_hearing_date: Joi.date().iso().greater(Joi.ref("filing_date")).messages({
    "date.base": "Invalid Next Hearing Date.",
    "date.greater": "Next Hearing Date must be later than Filing Date.",
  }),

  closed_date: Joi.date().iso().allow(null).messages({
    "date.base": "Invalid Closed Date.",
  }),

  case_value: Joi.number().precision(2).positive().messages({
    "number.base": "Case Value must be a valid number.",
    "number.positive": "Case Value must be greater than zero.",
  }),

  opposite_party_name: Joi.string().trim().max(150).allow("").messages({
    "string.max": "Opposite Party Name cannot exceed 150 characters.",
  }),

  opposite_party_advocate: Joi.string().trim().max(150).allow("").messages({
    "string.max": "Opposite Party Advocate cannot exceed 150 characters.",
  }),

  remarks: Joi.string().trim().max(1000).allow("").messages({
    "string.max": "Remarks cannot exceed 1000 characters.",
  }),

  client_id: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid Client selected.",
  }),

  assigned_to: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid Assigned User selected.",
  }),

  organizationId: Joi.string().uuid().allow(null).messages({
    "string.guid": "Invalid Organization ID.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});
export const updateCaseStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...caseStatuses)
    .required()
    .messages({
      "any.required": "Status is required.",
      "any.only": "Invalid Status selected.",
    }),
  remarks: Joi.string()
    .trim()
    .max(2000)
    .allow("")
    .optional()
    .messages({
      "string.max": "Remarks cannot exceed 2000 characters.",
    }),
}).messages({
  "object.base": "Request body must be an object.",
});

export const createDocumentSchema = Joi.object({
  case_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " case_id must be a string",
    "string.uuid": "Invalid case_id format",
    "string.guid": "Invalid case_id format",
    "any.required": " case_id is required",
  }),
  name: Joi.string().trim().max(200).required().messages({
    "any.required": "Document name is required.",
    "string.empty": "Document name is required.",
    "string.max": "Document name cannot exceed 200 characters.",
  }),
  document_type: Joi.string()
    .valid(...documentTypes)
    .required()
    .messages({
      "any.required": "Document type is required.",
      "string.empty": "Document type is required.",
      "any.only": "Invalid document type.",
    }),
  is_confidential: Joi.boolean().required().messages({
    "any.required": "Confidential flag is required.",
    "boolean.base": "Confidential flag must be true or false.",
  }),
  // tags: Joi.array().items(Joi.string().trim().max(50)).required().messages({
  //   "any.required": "Tags are required.",
  //   "array.base": "Tags must be an array.",
  //   "string.max": "Each tag cannot exceed 50 characters.",
  // }),
  expires_at: Joi.number().integer().min(1).optional().messages({
    "number.base": "Expiration must be a number of days.",
    "number.integer": "Expiration must be a whole number of days.",
    "number.min": "Expiration must be at least 1 day.",
  }),
});

export const createHearingSchema = Joi.object({
  case_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Case ID must be a string",
    "string.uuid": "Invalid Case ID format",
    "string.guid": "Invalid Case ID format",
    "any.required": "Case ID is required",
  }),
  hearing_date: Joi.date().iso().required().messages({
    "date.base": "Hearing date is required.",
    "any.required": "Hearing date is required.",
  }),
  hearing_time: Joi.date().iso().allow(null).optional(),
  status: Joi.string()
    .valid(...hearingStatuses)
    .optional()
    .default("scheduled")
    .messages({
      "any.only": "Invalid hearing status.",
    }),
  hearing_type: Joi.string()
    .valid(...hearingTypes)
    .optional()
    .default("general")
    .messages({
      "any.only": "Invalid hearing type.",
    }),
  court_name: Joi.string().trim().max(200).allow("", null).optional(),
  court_number: Joi.string().trim().max(100).allow("", null).optional(),
  court_room: Joi.string().trim().max(100).allow("", null).optional(),
  judge_name: Joi.string().trim().max(100).allow("", null).optional(),
  bench_name: Joi.string().trim().max(100).allow("", null).optional(),
  purpose: Joi.string().trim().max(500).allow("", null).optional(),
  agenda: Joi.string().trim().max(1000).allow("", null).optional(),
  description: Joi.string().trim().max(5000).allow("", null).optional(),
  outcome: Joi.string().trim().max(1000).allow("", null).optional(),
  order_details: Joi.string().trim().max(5000).allow("", null).optional(),
  adjournment_reason: Joi.string().trim().max(1000).allow("", null).optional(),
  next_hearing_date: Joi.date().iso().allow(null).optional(),
  reminder_at: Joi.date().iso().allow(null).optional(),
  reminder_sent: Joi.boolean().optional(),
  notes: Joi.string().trim().max(5000).allow("", null).optional(),
}).messages({
  "object.base": "Request body must be an object.",
});

export const updateHearingSchema = Joi.object({
  hearing_number: Joi.number().integer().positive().allow(null).optional(),
  hearing_date: Joi.date().iso().optional(),
  hearing_time: Joi.date().iso().allow(null).optional(),
  status: Joi.string()
    .valid(...hearingStatuses)
    .optional(),
  hearing_type: Joi.string()
    .valid(...hearingTypes)
    .optional(),
  court_name: Joi.string().trim().max(200).allow("", null).optional(),
  court_number: Joi.string().trim().max(100).allow("", null).optional(),
  court_room: Joi.string().trim().max(100).allow("", null).optional(),
  judge_name: Joi.string().trim().max(100).allow("", null).optional(),
  bench_name: Joi.string().trim().max(100).allow("", null).optional(),
  purpose: Joi.string().trim().max(500).allow("", null).optional(),
  agenda: Joi.string().trim().max(1000).allow("", null).optional(),
  description: Joi.string().trim().max(5000).allow("", null).optional(),
  outcome: Joi.string().trim().max(1000).allow("", null).optional(),
  order_details: Joi.string().trim().max(5000).allow("", null).optional(),
  adjournment_reason: Joi.string().trim().max(1000).allow("", null).optional(),
  next_hearing_date: Joi.date().iso().allow(null).optional(),
  reminder_at: Joi.date().iso().allow(null).optional(),
  reminder_sent: Joi.boolean().optional(),
  notes: Joi.string().trim().max(5000).allow("", null).optional(),
}).messages({
  "object.base": "Request body must be an object.",
});

export const getCaseDocumentSchema = Joi.object({
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " ID is required",
  }),
  docId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Document ID must be a string",
    "string.uuid": "Invalid Document ID format",
    "string.guid": "Invalid Document ID format",
    "any.required": "Document ID is required",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});

export const updateDocumentSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200).optional().messages({
    "string.empty": "Document name cannot be empty.",
    "string.min": "Document name must be at least 1 character.",
    "string.max": "Document name cannot exceed 200 characters.",
  }),
  documentType: Joi.string()
    .valid(...documentTypes)
    .optional()
    .messages({
      "any.only": "Invalid document type.",
    }),

  change_note: Joi.string().trim().max(500).optional().messages({
    "string.max": "Change note cannot exceed 500 characters.",
  }),
});

export const getCaseDocumentsSchema = Joi.object({
  caseId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " ID is required",
  }),
});
export const getCaseTasksSchema = Joi.object({
  caseId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " case ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " case ID is required",
  }),
});
export const getCaseTaskSchema = Joi.object({
  caseId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " case ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " case ID is required",
  }),
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "  ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": "  ID is required",
  }),
});
export const createCaseNoteSchema = Joi.object({
  content: Joi.string().trim().min(1).max(5000).required().messages({
    "string.empty": "Note content is required.",
    "string.min": "Note content must be at least 1 character.",
    "string.max": "Note content cannot exceed 5000 characters.",
    "any.required": "Note content is required.",
  }),
});
export const createCaseHistorySchema = Joi.object({
  action: Joi.string().trim().max(100).required().messages({
    "string.empty": "Action is required.",
    "string.max": "Action cannot exceed 100 characters.",
    "any.required": "Action is required.",
  }),
  fieldName: Joi.string().trim().max(100).allow("").optional().messages({
    "string.max": "Field name cannot exceed 100 characters.",
  }),
  oldValue: Joi.any().optional(),
  newValue: Joi.any().optional(),
  remarks: Joi.string().trim().max(500).allow("").optional().messages({
    "string.max": "Remarks cannot exceed 500 characters.",
  }),
}).messages({
  "object.base": "Request body must be an object.",
});
export const updateCaseHearingSchema = Joi.object({
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": " ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": " ID is required",
  }),
  caseId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Case ID must be a string",
    "string.uuid": "Invalid Case ID format",
    "string.guid": "Invalid Case ID format",
    "any.required": "Case ID is required",
  }),
});

/* =========================================================
   Validator Function
   ========================================================= */

//create case
export const validateCreateCase = (context) => {
  return createCasesSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
//update case
export const validateUpdateCase = (context) => {
  return updateCaseSchema.validate(context.req.body, { abortEarly: false });
};
export const validateUpdateCaseStatus = (context) => {
  return updateCaseStatusSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

// create document

export const validateCreateDocument = (context) => {
  return createDocumentSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

//  document params
export const validateGetCaseDocument = (context) => {
  return getCaseDocumentSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

//  document update
export const validateUpdateDocument = (context) => {
  return updateDocumentSchema.validate(context.req.body, { abortEarly: false });
};

export const validateDeleteCaseDocument = (context) => {
  return getCaseDocumentSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateGetDocumentVersions = (context) => {
  return getCaseDocumentSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateGetDocumentVersion = (context) => {
  return getDocumentVersionSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateGetCaseDocuments = (context) => {
  return getCaseDocumentsSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateGetCaseTasks = (context) => {
  return getCaseTasksSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateGetCaseTask = (context) => {
  return getCaseTaskSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateRestoreDocumentVersion = (context) => {
  return getDocumentVersionSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateCreateCaseNote = (context) => {
  return createCaseNoteSchema.validate(context.req.body, { abortEarly: false });
};

export const validateCreateCaseHistory = (context) => {
  return createCaseHistorySchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateCreateHearing = (context) => {
  return createHearingSchema.validate(context.req.body, { abortEarly: false });
};

export const validateUpdateHearing = (context) => {
  return updateHearingSchema.validate(context.req.body, { abortEarly: false });
};

export const validateUpdateCaseHearing = (context) => {
  return updateCaseHearingSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const addCaseMembersSchema = Joi.object({
  user_id: Joi.string().uuid().required().messages({
    "any.required": "user_id is required.",
    "string.guid": "user_id must be a valid UUID.",
  }),
});

export const validateAddCaseMembers = (context) => {
  return addCaseMembersSchema.validate(context.req.body, { abortEarly: false });
};

export const getCaseReportQuerySchema = Joi.object({
  sections: Joi.string().trim().allow("").optional().messages({
    "string.base": "Sections parameter must be a string.",
  }),
});

export const validateGetCaseReport = (context) => {
  return getCaseReportQuerySchema.validate(context.req?.query || {}, {
    abortEarly: false,
    convert: true,
  });
};

