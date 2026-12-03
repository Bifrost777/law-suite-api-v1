import express from "express";
import {
  recordPayment,
  getPayments,
  getPaymentById,
  getPaymentReconciliation,
  getPaymentReconciliationById,
  getTransactions,
  getTransactionById,
  createInvoice,
  getInvoices,
  getInvoiceById,
} from "../controllers/billingController.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { getIpAddress } from "../utils/helper.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = express.Router();

/**
 * POST /api/v1/billing/payments
 * Record payment, generate invoice data, and reconcile subscription status
 */
router.post(
  "/payments",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "billing-record-payment",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment recording attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  recordPayment,
);

/**
 * GET /api/v1/billing/payments
 * Retrieve paginated payment records with filters
 */
router.get(
  "/payments",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-payments",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment fetch requests.",
  }),
  authorizeUserPermissions("view-subscription"),
  getPayments,
);

/**
 * GET /api/v1/billing/payments/reconciliation
 * Retrieve payment reconciliation summary and transaction audit logs
 */
router.get(
  "/payments/reconciliation",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-payments-reconciliation",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment reconciliation requests.",
  }),
  authorizeUserPermissions("view-reconciliations"),
  getPaymentReconciliation,
);

/**
 * GET /api/v1/billing/payments/reconciliation/:id
 * Retrieve single payment detailed financial reconciliation audit report
 */
router.get(
  "/payments/reconciliation/:id",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-payment-reconciliation-by-id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment reconciliation detail requests.",
  }),
  authorizeUserPermissions("view-reconciliations"),
  getPaymentReconciliationById,
);

/**
 * GET /api/v1/billing/payments/:id
 * Retrieve details for a single payment by ID, transactionId, idempotencyKey, or invoiceNumber
 */
router.get(
  "/payments/:id",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-payment-by-id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many payment details fetch requests.",
  }),
  authorizeUserPermissions("view-subscription"),
  getPaymentById,
);



/**
 * GET /api/v1/billing/transactions
 * Retrieve transaction audit logs (success, pending, failed attempts) with filters & pagination
 */
router.get(
  "/transactions",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 120,
    route: "billing-get-transactions",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many transaction fetch requests.",
  }),
  authorizeUserPermissions("view-transactions"),
  getTransactions,
);

/**
 * GET /api/v1/billing/transactions/:id
 * Retrieve details for a single transaction by ID, transactionId, or orderId
 */
router.get(
  "/transactions/:id",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 120,
    route: "billing-get-transaction-by-id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many transaction details fetch requests.",
  }),
  authorizeUserPermissions("create-subscription"),
  getTransactionById,
);

/**
 * POST /api/v1/billing/invoices
 * Generate new structured invoice with line items and organization snapshot
 */
router.post(
  "/invoices",
  rateLimitMiddleware({
    limit: 30,
    windowInSeconds: 120,
    route: "billing-create-invoice",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many invoice generation attempts.",
  }),
  authorizeUserPermissions("create-subscription"),
  createInvoice,
);

/**
 * GET /api/v1/billing/invoices
 * Retrieve list of invoices with filters and pagination
 */
router.get(
  "/invoices",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-invoices",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many invoice list requests.",
  }),
  authorizeUserPermissions("view-subscription"),
  getInvoices,
);

/**
 * GET /api/v1/billing/invoices/:id
 * Retrieve details for a single invoice by ID or invoice number
 */
router.get(
  "/invoices/:id",
  rateLimitMiddleware({
    limit: 50,
    windowInSeconds: 60,
    route: "billing-get-invoice-by-id",
    keyResolver: (req) => getIpAddress(req),
    customMessage: "Too many invoice details requests.",
  }),
  authorizeUserPermissions("view-subscription"),
  getInvoiceById,
);

export default router;
