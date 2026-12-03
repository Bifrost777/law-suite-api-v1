import Joi from "joi";

export const recordPaymentSchema = Joi.object({
  organization_id: Joi.string().optional(),
  subscription_id: Joi.number().integer().positive().required().messages({
    "number.base": "subscription_id must be a valid number",
    "any.required": "subscription_id is required",
  }),
  amount: Joi.number().positive().optional(),
  tax_amount: Joi.number().min(0).optional(),
  total_amount: Joi.number().positive().optional(),
  payment_method: Joi.string()
    .valid("card", "upi", "netBanking", "cash")
    .required()
    .messages({
      "any.only": "payment_method must be one of card, upi, netBanking, cash",
      "any.required": "payment_method is required",
    }),
  transaction_id: Joi.string().optional(),
  idempotency_key: Joi.string().max(255).optional(),
  payment_date: Joi.date().iso().optional().default(() => new Date().toISOString()),
}).messages({
  "object.base": "Request body should be an object",
});

export const getTransactionsQuerySchema = Joi.object({
  organization_id: Joi.string().optional(),
  status: Joi.string().valid("pending", "completed", "failed").optional(),
  payment_method: Joi.string()
    .valid("card", "upi", "netBanking", "cash")
    .optional(),
  sort: Joi.string().allow("").optional(),
  date_by: Joi.string()
    .valid("created_at", "updated_at")
    .optional(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  page: Joi.number().integer().min(1).optional().default(1),
  limit: Joi.number().integer().min(1).max(100).optional().default(10),
  size: Joi.number().integer().min(1).max(100).optional(),
  search: Joi.string().allow("").optional(),
});

export const createInvoiceItemSchema = Joi.object({
  description: Joi.string().required().messages({
    "any.required": "Item description is required",
    "string.empty": "Item description cannot be empty",
  }),
  quantity: Joi.number().positive().default(1),
  unit_price: Joi.number().min(0).required().messages({
    "any.required": "Item unit_price is required",
    "number.min": "unit_price must be greater than or equal to 0",
  }),
  tax_rate: Joi.number().min(0).max(100).default(18),
});

export const createInvoiceSchema = Joi.object({
  organization_id: Joi.string().optional(),
  subscription_id: Joi.number().integer().positive().optional().allow(null),
  invoice_date: Joi.date().iso().optional().default(() => new Date().toISOString()),
  due_date: Joi.date().iso().optional(),
  billing_period: Joi.string().optional().default("monthly"),
  items: Joi.array().items(createInvoiceItemSchema).min(1).required().messages({
    "any.required": "items array is required",
    "array.min": "At least one item is required in items",
  }),
  discount: Joi.number().min(0).optional().default(0),
  notes: Joi.string().allow("", null).optional(),
  currency: Joi.string().default("INR"),
}).messages({
  "object.base": "Request body should be an object",
});

export const getInvoicesQuerySchema = Joi.object({
  organization_id: Joi.string().optional(),
  status: Joi.string()
    .valid("unpaid", "paid", "draft", "issued", "overdue", "cancelled", "refunded")
    .optional(),
  sort: Joi.string().allow("").optional(),
  date_by: Joi.string()
    .valid("created_at", "updated_at", "issued_at", "due_date")
    .optional(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  page: Joi.number().integer().min(1).optional().default(1),
  limit: Joi.number().integer().min(1).max(100).optional().default(10),
  size: Joi.number().integer().min(1).max(100).optional(),
  search: Joi.string().allow("").optional(),
});

export const transactionIdParamSchema = Joi.object({
  id: Joi.string().trim().required().messages({
    "string.base": "Transaction ID must be a string",
    "string.empty": "Transaction ID cannot be empty",
    "any.required": "Transaction ID is required",
  }),
});

export const invoiceIdParamSchema = Joi.object({
  id: Joi.string().trim().required().messages({
    "string.base": "Invoice ID must be a string",
    "string.empty": "Invoice ID cannot be empty",
    "any.required": "Invoice ID is required",
  }),
});

export const paymentIdParamSchema = Joi.object({
  id: Joi.string().trim().required().messages({
    "string.base": "Payment ID must be a string",
    "string.empty": "Payment ID cannot be empty",
    "any.required": "Payment ID is required",
  }),
});

export const paymentReconciliationIdParamSchema = Joi.object({
  id: Joi.string().trim().required().messages({
    "string.base": "Payment ID must be a string",
    "string.empty": "Payment ID cannot be empty",
    "any.required": "Payment ID is required",
  }),
});

export const getPaymentsQuerySchema = Joi.object({
  organization_id: Joi.string().optional(),
  status: Joi.string().valid("pending", "completed", "failed").optional(),
  payment_method: Joi.string()
    .valid("card", "upi", "netBanking", "cash")
    .optional(),
  sort: Joi.string().allow("").optional(),
  date_by: Joi.string()
    .valid("created_at", "updated_at", "payment_date")
    .optional(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  page: Joi.number().integer().min(1).optional().default(1),
  limit: Joi.number().integer().min(1).max(100).optional().default(10),
  size: Joi.number().integer().min(1).max(100).optional(),
  search: Joi.string().allow("").optional(),
});

export const getPaymentReconciliationQuerySchema = Joi.object({
  organization_id: Joi.string().optional(),
  status: Joi.string().valid("matched", "unmatched", "unreconciled", "failed", "all").optional(),
  payment_method: Joi.string()
    .valid("card", "upi", "netBanking", "cash")
    .optional(),
  sort: Joi.string().allow("").optional(),
  date_by: Joi.string()
    .valid("created_at", "updated_at", "payment_date")
    .optional(),
  from_date: Joi.date().iso().optional(),
  to_date: Joi.date().iso().optional(),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  page: Joi.number().integer().min(1).optional().default(1),
  limit: Joi.number().integer().min(1).max(100).optional().default(10),
  size: Joi.number().integer().min(1).max(100).optional(),
  search: Joi.string().allow("").optional(),
});

export const validateRecordPayment = (context) => {
  return recordPaymentSchema.validate(context.req.body, { abortEarly: false });
};

export const validateGetTransactionsQuery = (context) => {
  return getTransactionsQuerySchema.validate(context.req.query, { abortEarly: false });
};

export const validateCreateInvoice = (context) => {
  return createInvoiceSchema.validate(context.req.body, { abortEarly: false });
};

export const validateGetInvoicesQuery = (context) => {
  return getInvoicesQuerySchema.validate(context.req.query, { abortEarly: false });
};

export const validateTransactionIdParam = (context) => {
  return transactionIdParamSchema.validate(context.req?.params || {}, { abortEarly: false });
};

export const validateInvoiceIdParam = (context) => {
  return invoiceIdParamSchema.validate(context.req?.params || {}, { abortEarly: false });
};

export const validatePaymentIdParam = (context) => {
  return paymentIdParamSchema.validate(context.req?.params || {}, { abortEarly: false });
};

export const validatePaymentReconciliationIdParam = (context) => {
  return paymentReconciliationIdParamSchema.validate(context.req?.params || {}, { abortEarly: false });
};

export const validateGetPaymentsQuery = (context) => {
  return getPaymentsQuerySchema.validate(context.req?.query || {}, { abortEarly: false });
};

export const validateGetPaymentReconciliationQuery = (context) => {
  return getPaymentReconciliationQuerySchema.validate(context.req?.query || {}, { abortEarly: false });
};



