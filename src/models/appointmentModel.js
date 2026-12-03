import Joi from "joi";
import {
  AppointmentStatus,
  AppointmentType,
  MeetingType,
} from "@prisma/client";

const appointmentStatuses = Object.values(AppointmentStatus);
const appointmentTypes = Object.values(AppointmentType);
const meetingTypes = Object.values(MeetingType);
/* =========================================================
   Schema Definition
   ========================================================= */

//CREATE APPOINTMENT
export const createAppointmentSchema = Joi.object({
  lawyer_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.uuid": "Lawyer ID must be a valid UUID.",
    "any.required": "Lawyer ID is required.",
    "string.empty": "Lawyer ID is required.",
  }),

  client_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.uuid": "Client ID must be a valid UUID.",
    "any.required": "Client ID is required.",
    "string.empty": "Client ID is required.",
  }),
  appointment_date: Joi.date().iso().required().messages({
    "date.base": "Appointment date must be a valid date.",
    "date.format": "Appointment date must be in ISO 8601 format.",
    "any.required": "Appointment date is required.",
  }),

  start_time: Joi.date().iso().optional().allow(null).messages({
    "date.base": "Start time must be a valid date.",
    "date.format": "Start time must be in ISO 8601 format.",
  }),

  end_time: Joi.date().iso().optional().allow(null).messages({
    "date.base": "End time must be a valid date.",
    "date.format": "End time must be in ISO 8601 format.",
  }),

  duration: Joi.number()
    .integer()
    .min(15)
    .max(480)
    .optional()
    .default(60)
    .messages({
      "number.base": "Duration must be a number.",
      "number.min": "Duration must be at least 15 minutes.",
      "number.max": "Duration cannot exceed 480 minutes (8 hours).",
    }),
  status: Joi.string()
    .valid("pending", "confirmed", "completed", "cancelled", "rescheduled")
    .required()
    .messages({
      "any.only": "Status must be one of: pending, confirmed, completed, cancelled, rescheduled.",
      "any.required": "Status is required.",
      "string.empty": "Status is required.",
    }),
  response_note: Joi.string()
    .trim()
    .max(2000)
    .allow(null, "")
    .messages({
      "string.max": "Response Note cannot exceed 2000 characters.",
    }),
  type: Joi.string()
    .valid(...appointmentTypes)
    .optional()
    .default("consultation")
    .messages({
      "any.only": `Appointment type must be one of: ${appointmentTypes.join(", ")}.`,
    }),

  subject: Joi.string().trim().max(255).optional().allow("", null).messages({
    "string.max": "Subject cannot exceed 255 characters.",
  }),

  description: Joi.string()
    .trim()
    .max(2000)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Description cannot exceed 2000 characters.",
    }),

  meeting_type: Joi.string()
    .valid(...meetingTypes)
    .optional()
    .default("in_person")
    .messages({
      "any.only": `Meeting type must be one of: ${meetingTypes.join(", ")}.`,
    }),

  meeting_link: Joi.string()
    .trim()
    .max(1000)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Meeting link cannot exceed 1000 characters.",
    }),

  location: Joi.string().trim().max(500).optional().allow("", null).messages({
    "string.max": "Location cannot exceed 500 characters.",
  }),

  reminder_at: Joi.date().iso().optional().allow(null).messages({
    "date.base": "Reminder time must be a valid date.",
  }),

  case_id: Joi.string()
    .uuid({ version: "uuidv4" })
    .optional()
    .allow(null)
    .messages({
      "string.uuid": "Case ID must be a valid UUID.",
    }),
});

// UPDATE APPOINTMENT
export const updateAppointmentSchema = Joi.object({
  appointment_date: Joi.date().iso().optional().messages({
    "date.base": "Appointment date must be a valid date.",
    "date.format": "Appointment date must be in ISO 8601 format.",
  }),
  lawyer_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.uuid": "Lawyer ID must be a valid UUID.",
    "any.required": "Lawyer ID is required.",
    "string.empty": "Lawyer ID is required.",
  }),
  case_id: Joi.string()
    .uuid({ version: "uuidv4" })
    .allow(null, "")
    .messages({
      "string.base": "case_id must be a string",
      "string.uuid": "Invalid case_id format",
      "string.guid": "Invalid case_id format",
    }),
  status: Joi.string()
    .valid("pending", "confirmed", "completed", "cancelled", "rescheduled")
    .required()
    .messages({
      "any.only": "Status must be one of: pending, confirmed, completed, cancelled, rescheduled.",
      "any.required": "Status is required.",
      "string.empty": "Status is required.",
    }),
  subject: Joi.string().trim().max(255).optional().allow("", null).messages({
    "string.max": "Subject cannot exceed 255 characters.",
  }),

  client_id: Joi.string().uuid({ version: "uuidv4" }).required().messages({
    "string.uuid": "Client ID must be a valid UUID.",
    "any.required": "Client ID is required.",
    "string.empty": "Client ID is required.",
  }),
  status: Joi.string()
    .valid("pending", "confirmed", "completed", "cancelled", "rescheduled")
    .required()
    .messages({
      "any.only": "Status must be one of: pending, confirmed, completed, cancelled, rescheduled.",
      "any.required": "Status is required.",
      "string.empty": "Status is required.",
    }),
  response_note: Joi.string()
    .trim()
    .max(2000)
    .allow(null, "")
    .messages({
      "string.max": "Response Note cannot exceed 2000 characters.",
    }),
  start_time: Joi.date().iso().optional().allow(null),
  end_time: Joi.date().iso().optional().allow(null),

  duration: Joi.number().integer().min(15).max(480).optional().messages({
    "number.base": "Duration must be a number.",
    "number.min": "Duration must be at least 15 minutes.",
    "number.max": "Duration cannot exceed 480 minutes (8 hours).",
  }),

  type: Joi.string()
    .valid(...appointmentTypes)
    .optional()
    .messages({
      "any.only": `Appointment type must be one of: ${appointmentTypes.join(", ")}.`,
    }),

  subject: Joi.string().trim().max(255).optional().allow("", null),

  description: Joi.string()
    .trim()
    .max(2000)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Description cannot exceed 2000 characters.",
    }),

  meeting_type: Joi.string()
    .valid(...meetingTypes)
    .optional(),

  meeting_link: Joi.string().trim().max(1000).optional().allow("", null),
  location: Joi.string().trim().max(500).optional().allow("", null),
  reminder_at: Joi.date().iso().optional().allow(null),

  notes: Joi.string().trim().max(1000).optional().allow("", null).messages({
    "string.max": "Notes cannot exceed 1000 characters.",
  }),
});

//Process an appointment decision (approve or reject)
export const decisionSchema = Joi.object({
  status: Joi.string()
    .valid("confirmed", "approved", "rejected")
    .required()
    .messages({
      "any.required": "Status is required.",
      "string.empty": "Status is required.",
      "any.only": "Status must be 'confirmed', 'approved', or 'rejected'.",
    }),

  response_note: Joi.string()
    .trim()
    .max(1000)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Response note cannot exceed 1000 characters.",
    }),

  meeting_link: Joi.string()
    .trim()
    .max(1000)
    .optional()
    .allow("", null)
    .messages({
      "string.max": "Meeting link cannot exceed 1000 characters.",
    }),

  location: Joi.string().trim().max(500).optional().allow("", null).messages({
    "string.max": "Location cannot exceed 500 characters.",
  }),

  proposed_alternative_date: Joi.date().iso().optional().allow(null).messages({
    "date.base": "Proposed alternative date must be a valid date.",
    "date.format": "Proposed alternative date must be in ISO 8601 format.",
  }),

  notes: Joi.when("status", {
    is: Joi.valid("confirmed", "approved"),
    then: Joi.string().trim().max(500).allow("", null).optional(),
    otherwise: Joi.forbidden(),
  }),

  reason: Joi.when("status", {
    is: "rejected",
    then: Joi.string().trim().max(500).allow("", null).optional(),
    otherwise: Joi.forbidden(),
  }),
});

//RESCHEDULE APPOINTMENT
export const rescheduleAppointmentSchema = Joi.object({
  new_date: Joi.date().iso().required().messages({
    "date.base": "New appointment date must be a valid date.",
    "date.format": "New appointment date must be in ISO 8601 format.",
    "any.required": "New appointment date is required.",
  }),
  reason: Joi.string().trim().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters.",
  }),
});

export const updateAppointmentStatusSchema = Joi.object({
  status: Joi.string().valid("completed", "cancelled").required().messages({
    "any.required": "Status is required.",
    "string.empty": "Status is required.",
    "any.only": "Status must be 'completed' or 'cancelled'.",
  }),

  notes: Joi.string().trim().max(1000).optional().allow("", null).messages({
    "string.max": "Notes cannot exceed 1000 characters.",
  }),
});


/* =========================================================
   Validator Functions
   ========================================================= */
export const validateCreateAppointment = (context) => {
  return createAppointmentSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateUpdateAppointment = (context) => {
  return updateAppointmentSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateDecision = (context) => {
  return decisionSchema.validate(context.req.body, {
    abortEarly: false,
  });
};

export const validateRescheduleAppointment = (context) => {
  return rescheduleAppointmentSchema.validate(context.req.body, {
    abortEarly: false,
  });
};
export const validateUpdateAppointmentStatus = (context) => {
  return updateAppointmentStatusSchema.validate(context.req.body, {
    abortEarly: false,
  });
};




