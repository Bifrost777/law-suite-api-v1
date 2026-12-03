import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import {
  validateRecordPayment,
  validateGetTransactionsQuery,
  validateCreateInvoice,
  validateGetInvoicesQuery,
  validateInvoiceIdParam,
  validateTransactionIdParam,
  validatePaymentIdParam,
  validatePaymentReconciliationIdParam,
  validateGetPaymentsQuery,
  validateGetPaymentReconciliationQuery,
} from "../models/billingModel.js";
import * as billingRepository from "../repository/billingRepository.js";


/**
 * POST /api/v1/billing/payments
 * Record payment, generate invoice data, and reconcile subscription status
 */
export const recordPayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRecordPayment(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.recordPaymentAndReconcileRepo(context);
    return response(context, HTTP_CREATED, "Payment recorded and subscription reconciled successfully.", data);
  } catch (error) {
    console.error("Error recording payment and reconciliation:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/payments
 * Get payments list with pagination and filtering
 */
export const getPayments = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetPaymentsQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getPaymentsRepo(context);
    return response(context, HTTP_OK, "Payments fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching payments list:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/payments/:id
 * Get single payment details by ID, transactionId, idempotencyKey, or invoiceNumber
 */
export const getPaymentById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePaymentIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getPaymentByIdRepo(context);
    return response(context, HTTP_OK, "Payment details fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching payment details:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/payments/reconciliation
 * Get payment financial reconciliation report and transactions list
 */
export const getPaymentReconciliation = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetPaymentReconciliationQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getPaymentReconciliationRepo(context);
    return response(context, HTTP_OK, "Payment reconciliation fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching payment reconciliation:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/payments/reconciliation/:id
 * Get single payment detailed financial reconciliation report
 */
export const getPaymentReconciliationById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePaymentReconciliationIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getPaymentReconciliationByIdRepo(context);
    return response(context, HTTP_OK, "Payment reconciliation details fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching payment reconciliation details:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/transactions
 * Get transaction history with pagination and filtering
 */
export const getTransactions = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetTransactionsQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getTransactionsRepo(context);
    return response(context, HTTP_OK, "Transactions fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching billing transaction history:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/billing/invoices
 * Generate a new structured invoice with line items
 */
export const createInvoice = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateInvoice(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.createInvoiceRepo(context);
    return response(context, HTTP_CREATED, "Invoice generated successfully", data);
  } catch (error) {
    console.error("Error generating invoice:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/invoices
 * Get paginated invoices with filtering
 */
export const getInvoices = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetInvoicesQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getInvoicesRepo(context);
    return response(context, HTTP_OK, "Invoices fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching invoices:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/invoices/:id
 * Get single invoice details by ID or invoice number
 */
export const getInvoiceById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInvoiceIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getInvoiceByIdRepo(context);
    return response(context, HTTP_OK, "Invoice details fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching invoice details:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/billing/transactions/:id
 * Get single transaction details by ID, transactionId, or orderId
 */
export const getTransactionById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateTransactionIdParam(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await billingRepository.getTransactionByIdRepo(context);
    return response(context, HTTP_OK, "Transaction details fetched successfully.", data);
  } catch (error) {
    console.error("Error fetching transaction details:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};



