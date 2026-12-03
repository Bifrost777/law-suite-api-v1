import Joi from "joi";
import {
  CaseType,
  CaseCategory,
  CasePriority,
  CaseStatus,
  DocumentType,
  HearingStatus,
  NoteType,
  AppointmentStatus,
  AppointmentType,
} from "@prisma/client";

const caseTypes = Object.values(CaseType);
const caseCategories = Object.values(CaseCategory);
const priorities = Object.values(CasePriority);
const caseStatuses = Object.values(CaseStatus);
const documentTypes = Object.values(DocumentType);

/* =========================================================
   Schema Definition
   ========================================================= */

export const updateDocumentSchema = Joi.object({
  name: Joi.string().trim().min(1).max(200).optional().messages({
    "string.empty": "Document name cannot be empty.",
    "string.min": "Document name must be at least 1 character.",
    "string.max": "Document name cannot exceed 200 characters.",
  }),

  document_type: Joi.string()
    .valid(...documentTypes)
    .optional()
    .messages({
      "any.only": "Invalid document type.",
    }),

  is_confidential: Joi.boolean().optional(),
  tags: Joi.array().items(Joi.string()).optional(),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update.",
  });
export const getDocumentVersionSchema = Joi.object({
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "ID must be a string",
    "string.uuid": "Invalid ID format",
    "string.guid": "Invalid ID format",
    "any.required": "ID is required",
  }),
  versionId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Version ID must be a string",
    "string.uuid": "Invalid Version ID format",
    "string.guid": "Invalid Version ID format",
    "any.required": "Version ID is required",
  }),
}).messages({
  "object.base": "Request parameters must be an object.",
});
export const createDocumentVersionSchema = Joi.object({
  change_note: Joi.string().trim().max(500).optional().messages({
    "string.base": "Change note must be a string.",
    "string.max": "Change note cannot exceed 500 characters.",
  }),
});
export const deleteDocumentVersionSchema = Joi.object({
  id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Document ID must be a string.",
    "string.empty": "Document ID is required.",
    "string.uuid": "Invalid document ID format.",
    "any.required": "Document ID is required.",
  }),
  versionId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Version ID must be a string.",
    "string.empty": "Version ID is required.",
    "string.uuid": "Invalid version ID format.",
    "any.required": "Version ID is required.",
  }),
}).required();

export const restoreDocumentVersionSchema = Joi.object({
  versionId: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.base": "Version ID must be a string.",
    "string.empty": "Version ID is required.",
    "string.uuid": "Invalid version ID format.",
    "any.required": "Version ID is required.",
  }),
}).required();

/* =========================================================
   Validator Function
   ========================================================= */
//  document update
export const validateUpdateDocument = (context) => {
  return updateDocumentSchema.validate(context.req.body, { abortEarly: false });
};
export const validateGetDocumentVersion = (context) => {
  return getDocumentVersionSchema.validate(context.req.params, {
    abortEarly: false,
  });
};
//create document version
export const validateCreateDocumentVersion = (context) => {
  return createDocumentVersionSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
export const validateDeleteDocumentVersion = (context) => {
  return deleteDocumentVersionSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

export const validateRestoreDocumentVersion = (context) => {
  return restoreDocumentVersionSchema.validate(context.req.params, {
    abortEarly: false,
  });
};

/* ========================================================= */
const caseDocumentTreeQuerySchema = Joi.object({
  documentType: Joi.string()
    .valid(
      "petition",
      "order",
      "judgement",
      "evidence",
      "contract",
      "correspondence",
      "report",
      "other",
    )
    .optional(),
});

export const validateCaseDocumentTreeQuery = (context) => {
  return caseDocumentTreeQuerySchema.validate(context.req.query, {
    abortEarly: false,
  });
};
