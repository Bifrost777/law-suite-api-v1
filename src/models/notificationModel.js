import Joi from "joi";

export const getNotificationsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  isRead: Joi.boolean().optional(),
  type: Joi.string().optional(),
});

export const notificationIdParamSchema = Joi.object({
  id: Joi.string().uuid().required().messages({
    "string.empty": "Notification ID is required.",
    "string.guid": "Invalid Notification ID format.",
  }),
});

export const validateGetNotificationsQuery = (context) => {
  return getNotificationsQuerySchema.validate(context.req.query, { abortEarly: false });
};

export const validateNotificationIdParam = (context) => {
  return notificationIdParamSchema.validate(context.req.params, { abortEarly: false });
};
