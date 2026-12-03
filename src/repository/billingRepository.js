import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_NOT_FOUND,
  HTTP_FORBIDDEN,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getUserId, getRole } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


/**
 * Safely add months to a date, pinning to the last day of target month if overflow occurs (e.g. Jan 31 + 1 mo => Feb 28/29)
 */
export const addMonthsSafe = (startDate, months) => {
  const date = new Date(startDate);
  const targetMonth = date.getMonth() + months;
  const originalDay = date.getDate();
  
  date.setMonth(targetMonth);
  if (date.getDate() !== originalDay) {
    date.setDate(0);
  }
  return date;
};

/**
 * Safely add years to a date
 */
export const addYearsSafe = (startDate, years) => {
  return addMonthsSafe(startDate, years * 12);
};

/**
 * Get active GST tax rate from DB
 */
export const getActiveTaxRate = async (db = prisma) => {
  const taxRecord = await db.tax.findFirst({
    where: { deletedAt: null, type: "GST", isActive: true },
    orderBy: { createdAt: "desc" },
    select: { rate: true },
  });
  return taxRecord?.rate ? Number(taxRecord.rate) : 18.0;
};

/**
 * Generate a unique sequential invoice number atomically via PostgreSQL sequence (e.g. INV-2026-000101)
 */
export const generateInvoiceNumber = async (db = prisma) => {
  const year = new Date().getFullYear();
  const seqName = `invoice_seq_${year}`;
  const prefix = `INV-${year}-`;

  const initSql = `
    DO $$
    DECLARE
      max_num INT;
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'S' AND c.relname = '${seqName}'
      ) THEN
        PERFORM pg_advisory_xact_lock(hashtext('${seqName}'));
        IF NOT EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind = 'S' AND c.relname = '${seqName}'
        ) THEN
          SELECT COALESCE(MAX(
            NULLIF(regexp_replace(substring("invoiceNumber" from 10), '[^0-9]', '', 'g'), '')::INTEGER
          ), 0) INTO max_num
          FROM "Invoice"
          WHERE "invoiceNumber" LIKE '${prefix}%';

          EXECUTE format('CREATE SEQUENCE %I START WITH %s', '${seqName}', max_num + 1);
        END IF;
      END IF;
    END $$;
  `;

  await db.$executeRawUnsafe(initSql);

  const res = await db.$queryRawUnsafe(`SELECT nextval('${seqName}') as num`);
  const numVal = Number(res[0]?.num);
  return `${prefix}${numVal.toString().padStart(6, "0")}`;
};

/**
 * Helper to create an Invoice with atomic number generation and retry logic on P2002 (unique constraint on invoiceNumber)
 */
export const createInvoiceWithRetry = async (db = prisma, invoiceData, maxRetries = 5) => {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      const invoiceNumber = await generateInvoiceNumber(db);
      const invoice = await db.invoice.create({
        data: {
          ...invoiceData,
          invoiceNumber,
        },
      });
      return invoice;
    } catch (err) {
      const isP2002InvoiceNumber =
        err?.code === "P2002" &&
        (Array.isArray(err?.meta?.target)
          ? err.meta.target.includes("invoiceNumber")
          : typeof err?.meta?.target === "string"
          ? err.meta.target.includes("invoiceNumber")
          : err?.message?.includes("invoiceNumber"));

      if (isP2002InvoiceNumber && attempt < maxRetries - 1) {
        attempt++;
        console.warn(
          `[createInvoiceWithRetry] Collision on invoiceNumber (attempt ${attempt}/${maxRetries}). Retrying...`
        );
        continue;
      }
      throw err;
    }
  }
};

/**
 * Helper to generate Invoice, Line Items, and link Payment record atomically
 */
export const createInvoiceForPayment = async (
  db = prisma,
  {
    payment,
    subscription,
    organization,
    startDate,
    endDate,
    description,
    issuedAt,
  } = {}
) => {
  if (!payment) return null;

  // If payment already has an invoice linked, return existing invoice
  if (payment.invoiceId) {
    const existing = await db.invoice.findUnique({
      where: { id: payment.invoiceId },
      include: { items: true },
    });
    if (existing) return existing;
  }

  const existingInvoice = await db.invoice.findFirst({
    where: { paymentId: payment.id },
    include: { items: true },
  });
  if (existingInvoice) {
    if (!payment.invoiceId) {
      await db.payment.update({
        where: { id: payment.id },
        data: {
          invoiceId: existingInvoice.id,
          invoiceNumber: existingInvoice.invoiceNumber,
        },
      });
    }
    return existingInvoice;
  }

  const org =
    organization ||
    (payment.organizationId
      ? await db.organization.findUnique({
          where: { id: payment.organizationId },
        })
      : null);
  const sub =
    subscription ||
    (payment.subscriptionId
      ? await db.subscription.findUnique({
          where: { id: payment.subscriptionId },
          include: { license: true },
        })
      : null);

  const baseAmount = payment.amount ?? 0;
  const taxRate = payment.taxRate ?? 18.0;
  const taxAmount = payment.taxAmount ?? 0;
  const totalAmount = payment.totalAmount ?? (Number(baseAmount) + Number(taxAmount));

  const invoice = await createInvoiceWithRetry(db, {
    organizationId: payment.organizationId,
    subscriptionId: payment.subscriptionId,
    paymentId: payment.id,
    billingName: org?.name || null,
    billingAddress: org?.address || null,
    billingCity: org?.city || null,
    billingState: org?.state || null,
    billingCountry: org?.country || null,
    billingPinCode: org?.pinCode || null,
    billingPeriodStart: startDate || sub?.startDate || new Date(),
    billingPeriodEnd: endDate || sub?.endDate || null,
    amount: baseAmount,
    taxRate: taxRate,
    taxAmount: taxAmount,
    totalAmount: totalAmount,
    status: "paid",
    issuedAt: issuedAt || payment.paymentDate || new Date(),
  });

  const planName = sub?.license?.name || "Subscription";
  const periodLabel = sub?.period === "yearly" ? "Annual" : "Monthly";
  const itemDescription =
    description || `${planName} - ${periodLabel} Subscription`;

  const item = await db.invoiceItem.create({
    data: {
      invoiceId: invoice.id,
      description: itemDescription,
      quantity: 1,
      unitPrice: baseAmount,
      taxRate: taxRate,
      taxAmount: taxAmount,
      totalAmount: totalAmount,
    },
  });

  await db.payment.update({
    where: { id: payment.id },
    data: {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
    },
  });

  return {
    ...invoice,
    items: [item],
  };
};

/**
 * Helper to fetch existing payment and format structured billing response
 */
const fetchExistingPaymentResponse = async (idempotencyKey) => {
  const existingPayment = await prisma.payment.findUnique({
    where: { idempotencyKey },
    include: {
      invoice: {
        include: {
          items: true,
        },
      },
      subscription: {
        include: {
          organization: true,
          license: true,
        },
      },
    },
  });

  if (!existingPayment) return null;

  return {
    payment_id: existingPayment.id,
    transaction_id: existingPayment.transactionId,
    status: existingPayment.status,
    amount: Number(existingPayment.amount),
    tax_rate: Number(existingPayment.taxRate ?? 18.0),
    tax_amount: Number(existingPayment.taxAmount ?? 0),
    total_amount: Number(existingPayment.totalAmount ?? 0),
    payment_method: existingPayment.paymentMethod,
    payment_date: existingPayment.paymentDate.toISOString(),
    idempotency_key: existingPayment.idempotencyKey,
    invoice: existingPayment.invoice
      ? {
          id: existingPayment.invoice.id,
          invoice_number: existingPayment.invoice.invoiceNumber,
          billing_name: existingPayment.invoice.billingName,
          billing_period_start: existingPayment.invoice.billingPeriodStart
            ? existingPayment.invoice.billingPeriodStart.toISOString()
            : null,
          billing_period_end: existingPayment.invoice.billingPeriodEnd
            ? existingPayment.invoice.billingPeriodEnd.toISOString()
            : null,
          issued_at: existingPayment.invoice.issuedAt.toISOString(),
          status: existingPayment.invoice.status,
          items: (existingPayment.invoice.items || []).map((item) => ({
            id: item.id,
            description: item.description,
            quantity: Number(item.quantity),
            unit_price: Number(item.unitPrice),
            tax_rate: Number(item.taxRate),
            tax_amount: Number(item.taxAmount),
            total_amount: Number(item.totalAmount),
          })),
        }
      : null,
    subscription: existingPayment.subscription
      ? {
          id: existingPayment.subscription.id,
          status: existingPayment.subscription.status,
          period: existingPayment.subscription.period,
          start_date: existingPayment.subscription.startDate.toISOString(),
          end_date: existingPayment.subscription.endDate
            ? existingPayment.subscription.endDate.toISOString()
            : null,
          organization: {
            id: existingPayment.subscription.organization?.id,
            name: existingPayment.subscription.organization?.name,
          },
          plan: {
            id: existingPayment.subscription.license?.id,
            name: existingPayment.subscription.license?.name,
            monthly_cost: Number(existingPayment.subscription.license?.monthlyCost || 0),
            yearly_cost: Number(existingPayment.subscription.license?.yearlyCost || 0),
          },
        }
      : null,
  };
};

/**
 * Low-level internal transaction recorder (Logs both successful and failed transaction attempts)
 */
export const recordTransactionRepo = async ({
  db = prisma,
  organizationId,
  subscriptionId = null,
  invoiceId = null,
  paymentId = null,
  amount,
  taxRate = 18.0,
  taxAmount = 0,
  totalAmount,
  paymentMethod = null,
  status,
  transactionId = null,
  orderId = null,
  failureReason = null,
  metadata = null,
}) => {
  const normalizedAmount = Number(amount ?? 0);
  const normalizedTaxRate = Number(taxRate ?? 18.0);
  const normalizedTaxAmount = Number(taxAmount ?? 0);
  const normalizedTotal = Number(totalAmount ?? (normalizedAmount + normalizedTaxAmount));

  return await db.transaction.create({
    data: {
      organizationId,
      subscriptionId: subscriptionId ? Number(subscriptionId) : null,
      invoiceId,
      paymentId,
      amount: normalizedAmount,
      taxRate: normalizedTaxRate,
      taxAmount: normalizedTaxAmount,
      totalAmount: normalizedTotal,
      paymentMethod: paymentMethod || null,
      status,
      transactionId: transactionId || null,
      orderId: orderId || null,
      failureReason: failureReason || null,
      metadata: metadata ? metadata : undefined,
    },
  });
};

/**
 * Record Payment, Reconcile Subscription, and Create Invoice Data
 */
export const recordPaymentAndReconcileRepo = async (context) => {
  const req = context.req;
  const authOrgId = getOrganizationId(req);
  const userId = getUserId(req);
  const userRole = getRole(req);

  const {
    organization_id,
    subscription_id,
    payment_method,
    transaction_id,
    payment_date,
  } = req.body;

  // 1. Idempotency Key Extraction & Validation
  const idempotencyKey = req.headers?.["idempotency-key"] || req.headers?.["Idempotency-Key"] || null;
  if (idempotencyKey) {
    if (typeof idempotencyKey !== "string" || idempotencyKey.trim().length < 16 || idempotencyKey.length > 255) {
      const error = new Error("Invalid Idempotency-Key header (must be a valid string between 16 and 255 characters).");
      error.statusCode = HTTP_BAD_REQUEST;
      throw error;
    }

    const existingPayment = await fetchExistingPaymentResponse(idempotencyKey.trim());
    if (existingPayment) {
      return existingPayment;
    }
  }

  // 2. Input Validations
  const parsedSubId = Number(subscription_id);
  if (!Number.isInteger(parsedSubId) || parsedSubId <= 0) {
    const error = new Error("Valid subscription_id is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const allowedMethods = ["card", "upi", "netBanking", "cash"];
  if (!payment_method || !allowedMethods.includes(payment_method)) {
    const error = new Error(`Invalid or missing payment_method. Allowed: ${allowedMethods.join(", ")}`);
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  let pDate = new Date();
  if (payment_date) {
    pDate = new Date(payment_date);
    if (isNaN(pDate.getTime())) {
      const error = new Error("Invalid payment_date format.");
      error.statusCode = HTTP_BAD_REQUEST;
      throw error;
    }
  }

  // 3. Multi-Tenant Authorization Check
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";
  const targetOrgId = isSuperAdmin ? (organization_id || authOrgId) : authOrgId;

  // 4. Verify subscription existence, soft-delete state, and organization ownership
  const subscription = await prisma.subscription.findFirst({
    where: {
      id: parsedSubId,
      organizationId: targetOrgId,
      deletedAt: null,
      organization: {
        deletedAt: null,
      },
      license: {
        deletedAt: null,
      },
    },
    include: {
      license: true,
      organization: true,
    },
  });

  if (!subscription) {
    const error = new Error(`Active subscription ID ${parsedSubId} not found for organization ${targetOrgId}.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  const renewableStatuses = ["active", "expired", "inactive"];
  if (!renewableStatuses.includes(subscription.status)) {
    const error = new Error(`Subscription with ID ${parsedSubId} has status '${subscription.status}' and cannot be reconciled.`);
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  // 5. Server-side price calculation and validation
  const isYearly = subscription.period === "yearly";
  const baseAmount = isYearly
    ? Number(subscription.license.yearlyCost)
    : Number(subscription.license.monthlyCost);

  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    const error = new Error("Invalid plan pricing: license monthly or yearly cost must be a positive number.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  // 6. Perform DB transaction with P2002 idempotency catch
  try {
    const result = await prisma.$transaction(async (tx) => {
      // Lookup tax rate within the active database transaction
      const activeTaxRate = await getActiveTaxRate(tx);
      const taxAmount = Number(((baseAmount * activeTaxRate) / 100).toFixed(2));
      const totalAmount = Number((baseAmount + taxAmount).toFixed(2));

      // a. Create Payment Record (with idempotencyKey)
      const payment = await tx.payment.create({
        data: {
          subscriptionId: parsedSubId,
          organizationId: targetOrgId,
          createdById: userId || null,
          amount: baseAmount,
          taxRate: activeTaxRate,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
          paymentMethod: payment_method,
          status: "completed",
          transactionId: transaction_id || null,
          idempotencyKey: idempotencyKey ? idempotencyKey.trim() : null,
          paymentDate: pDate,
        },
      });

      // b. Calculate Renewal Dates using safe date arithmetic
      const now = new Date();
      const isCurrentlyActive = subscription.status === "active" && subscription.endDate && new Date(subscription.endDate) > now;

      let startDate = subscription.startDate || now;
      let baseDate = now;

      if (isCurrentlyActive) {
        baseDate = new Date(subscription.endDate);
      } else {
        startDate = now;
        baseDate = now;
      }

      const newEndDate = isYearly
        ? addYearsSafe(baseDate, 1)
        : addMonthsSafe(baseDate, 1);

      // c. Generate Unique Invoice Number & Invoice Record with immutable organization billing snapshot
      const org = subscription.organization;

      const invoice = await createInvoiceWithRetry(tx, {
        organizationId: targetOrgId,
        subscriptionId: parsedSubId,
        paymentId: payment.id,
        billingName: org?.name || null,
        billingAddress: org?.address || null,
        billingCity: org?.city || null,
        billingState: org?.state || null,
        billingCountry: org?.country || null,
        billingPinCode: org?.pinCode || null,
        billingPeriodStart: startDate,
        billingPeriodEnd: newEndDate,
        amount: baseAmount,
        taxRate: activeTaxRate,
        taxAmount: taxAmount,
        totalAmount: totalAmount,
        status: "paid",
        issuedAt: pDate,
      });

      // d. Create Invoice Line Item
      const invoiceItem = await tx.invoiceItem.create({
        data: {
          invoiceId: invoice.id,
          description: `${subscription.license.name} - ${isYearly ? "Annual" : "Monthly"} Subscription`,
          quantity: 1,
          unitPrice: baseAmount,
          taxRate: activeTaxRate,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
        },
      });

      // Update payment with link to invoice
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        },
      });

      // e. Reconcile Subscription Status & Renewal Dates
      const updatedSubscription = await tx.subscription.update({
        where: { id: parsedSubId },
        data: {
          status: "active",
          startDate,
          endDate: newEndDate,
          reminderSent: false,
          reminderSentAt: null,
          amount: baseAmount,
          taxRate: activeTaxRate,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
        },
      });

      // f. Create Detailed RenewHistory Record
      await tx.renewHistory.create({
        data: {
          subscriptionId: parsedSubId,
          paymentId: payment.id,
          period: subscription.period,
          startDate,
          endDate: newEndDate,
          amount: baseAmount,
          taxRate: activeTaxRate,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
          createdById: userId || null,
        },
      });

      // g. Record Payment History Audit Snapshot
      await tx.paymentHistory.create({
        data: {
          organizationId: targetOrgId,
          subscriptionId: parsedSubId,
          paymentId: payment.id,
          amount: baseAmount,
          taxRate: activeTaxRate,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
          transactionId: transaction_id || null,
          createdById: userId || null,
        },
      });

      // h. Record transaction log (SUCCESS) with linked paymentId
      await recordTransactionRepo({
        db: tx,
        organizationId: targetOrgId,
        subscriptionId: parsedSubId,
        invoiceId: invoice.id,
        paymentId: payment.id,
        amount: baseAmount,
        taxRate: activeTaxRate,
        taxAmount: taxAmount,
        totalAmount: totalAmount,
        paymentMethod: payment_method,
        status: "completed",
        transactionId: transaction_id || null,
      });

      return {
        payment: updatedPayment,
        invoice,
        invoiceItem,
        subscription: updatedSubscription,
        taxRate: activeTaxRate,
        baseAmount,
        taxAmount,
        totalAmount,
      };
    });

    // Structured response format providing all data for frontend invoice rendering
    return {
      payment_id: result.payment.id,
      transaction_id: result.payment.transactionId,
      idempotency_key: result.payment.idempotencyKey || null,
      status: result.payment.status,
      amount: Number(result.payment.amount),
      tax_rate: Number(result.payment.taxRate || result.taxRate),
      tax_amount: Number(result.payment.taxAmount || 0),
      total_amount: Number(result.payment.totalAmount || 0),
      payment_method: result.payment.paymentMethod,
      payment_date: result.payment.paymentDate.toISOString(),
      invoice: {
        id: result.invoice.id,
        invoice_number: result.invoice.invoiceNumber,
        billing_name: result.invoice.billingName,
        billing_period_start: result.invoice.billingPeriodStart ? result.invoice.billingPeriodStart.toISOString() : null,
        billing_period_end: result.invoice.billingPeriodEnd ? result.invoice.billingPeriodEnd.toISOString() : null,
        issued_at: result.invoice.issuedAt.toISOString(),
        status: result.invoice.status,
        items: [
          {
            id: result.invoiceItem.id,
            description: result.invoiceItem.description,
            quantity: Number(result.invoiceItem.quantity),
            unit_price: Number(result.invoiceItem.unitPrice),
            tax_rate: Number(result.invoiceItem.taxRate),
            tax_amount: Number(result.invoiceItem.taxAmount),
            total_amount: Number(result.invoiceItem.totalAmount),
          },
        ],
      },
      subscription: {
        id: result.subscription.id,
        status: result.subscription.status,
        period: result.subscription.period,
        start_date: result.subscription.startDate.toISOString(),
        end_date: result.subscription.endDate.toISOString(),
        organization: {
          id: subscription.organization.id,
          name: subscription.organization.name,
        },
        plan: {
          id: subscription.license.id,
          name: subscription.license.name,
          monthly_cost: Number(subscription.license.monthlyCost),
          yearly_cost: Number(subscription.license.yearlyCost),
        },
      },
    };
  } catch (error) {
    // If a concurrent request created the payment with the same idempotency key, return the existing payment cleanly!
    if (error?.code === "P2002" && idempotencyKey) {
      const existingPayment = await fetchExistingPaymentResponse(idempotencyKey.trim());
      if (existingPayment) {
        return existingPayment;
      }
    }
    throw error;
  }
};

/**
 * Get Transaction History with Pagination & Filters
 */
export const getTransactionsRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page,
      size,
      limit,
      sort,
      search,
      status,
      payment_method,
      organization_id,
      start_date,
      end_date,
      from_date,
      to_date,
      date_by,
    } = req.query || {};

    page = parseInt(page, 10) || 1;
    size = Math.min(100, Math.max(1, parseInt(size || limit, 10) || 10));
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      transaction_id: "transactionId",
      order_id: "orderId",
      amount: "amount",
      tax_rate: "taxRate",
      tax_amount: "taxAmount",
      total_amount: "totalAmount",
      payment_method: "paymentMethod",
      status: "status",
      failure_reason: "failureReason",
      payment_id: "paymentId",
      invoice_id: "invoiceId",
      subscription_id: "subscriptionId",
      organization_id: "organizationId",
      created_at: "createdAt",
      updated_at: "updatedAt",
      deleted_at: "deletedAt",
    };

    const headers = req?.headers || req || {};
    const authOrgId = getOrganizationId(headers);
    const userRole = getRole(headers);
    const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

    const targetOrgId = isSuperAdmin
      ? (organization_id || authOrgId || null)
      : authOrgId;

    if (!targetOrgId && !isSuperAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      deletedAt: null,
    };

    if (targetOrgId) {
      where.organizationId = targetOrgId;
    }

    if (status) {
      where.status = status;
    }

    if (payment_method) {
      where.paymentMethod = payment_method;
    }

    const effectiveStartDate = start_date || from_date;
    const effectiveEndDate = end_date || to_date;
    const dateFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
    };
    const targetDateField = (date_by && dateFieldMap[date_by]) ? dateFieldMap[date_by] : "createdAt";

    if (effectiveStartDate || effectiveEndDate) {
      where[targetDateField] = {};
      if (effectiveStartDate) {
        const sDate = new Date(effectiveStartDate);
        if (!isNaN(sDate.getTime())) {
          where[targetDateField].gte = sDate;
        }
      }
      if (effectiveEndDate) {
        const eDate = new Date(effectiveEndDate);
        if (!isNaN(eDate.getTime())) {
          if (typeof effectiveEndDate === "string" && effectiveEndDate.length === 10) {
            eDate.setUTCHours(23, 59, 59, 999);
          }
          where[targetDateField].lte = eDate;
        }
      }
    }

    if (search?.trim()) {
      where.OR = [
        { transactionId: { contains: search.trim(), mode: "insensitive" } },
        { orderId: { contains: search.trim(), mode: "insensitive" } },
        { failureReason: { contains: search.trim(), mode: "insensitive" } },
        { organization: { name: { contains: search.trim(), mode: "insensitive" } } },
        { invoice: { invoiceNumber: { contains: search.trim(), mode: "insensitive" } } },
      ];
    }

    const total = await prisma.transaction.count({ where });

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy,
      skip,
      take: size,
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        subscription: {
          select: {
            id: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
          },
        },
        payment: {
          select: {
            id: true,
            paymentDate: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-created_at");
      if (isSuperAdmin && organization_id) params.set("organization_id", organization_id);
      if (status) params.set("status", status);
      if (payment_method) params.set("payment_method", payment_method);
      if (date_by) params.set("date_by", date_by);
      if (effectiveStartDate) params.set("start_date", effectiveStartDate);
      if (effectiveEndDate) params.set("end_date", effectiveEndDate);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      transaction_id: "TRANSACTION ID",
      payment_id: "PAYMENT ID",
      invoice_number: "INVOICE NUMBER",
      organization_id: "ORGANIZATION ID",
      organization_name: "ORGANIZATION NAME",
      subscription_id: "SUBSCRIPTION ID",
      amount: "AMOUNT",
      tax_rate: "TAX RATE (%)",
      tax_amount: "TAX AMOUNT",
      total_amount: "TOTAL AMOUNT",
      payment_method: "PAYMENT METHOD",
      status: "STATUS",
      failure_reason: "FAILURE REASON",
      payment_date: "PAYMENT DATE",
      transaction_date: "TRANSACTION DATE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!transactions || transactions.length === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    const items = transactions.map((t) => ({
      id: t.id,
      transaction_id: t.transactionId || t.id,
      payment_id: t.paymentId || t.payment?.id || null,
      invoice_id: t.invoiceId || t.invoice?.id || null,
      invoice_number: t.invoice?.invoiceNumber || null,
      organization_id: t.organizationId,
      organization_name: t.organization?.name || null,
      subscription_id: t.subscriptionId || null,

      amount: Number(t.amount || 0),
      tax_rate: t.taxRate ? Number(t.taxRate) : 18.0,
      tax_amount: Number(t.taxAmount || 0),
      total_amount: Number(t.totalAmount || 0),

      payment_method: t.paymentMethod || null,
      status: t.status,
      failure_reason: t.failureReason || null,

      payment_date: t.payment?.paymentDate ? t.payment.paymentDate.toISOString() : null,
      transaction_date: t.createdAt.toISOString(),
      created_at: t.createdAt.toISOString(),
      updated_at: t.updatedAt.toISOString(),
    }));

    await createAuditLog(context, {
      organizationId: targetOrgId || authOrgId,
      action: AUDIT_ACTIONS.TRANSACTION_VIEW,
      resourceType: "transaction",
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting transactions list:", error);
    throw error;
  }
};

/**
 * POST /api/v1/billing/invoices
 * Generate a new structured invoice with line items and organization snapshot
 */
export const createInvoiceRepo = async (context) => {
  const { req } = context;
  const body = req.body || {};

  const headers = req?.headers || req || {};
  const authOrgId = getOrganizationId(headers);
  const userId = getUserId(headers);
  const userRole = getRole(headers);
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

  const targetOrgId = isSuperAdmin
    ? (body.organization_id || authOrgId)
    : (authOrgId || body.organization_id);

  if (!targetOrgId) {
    const error = new Error("Organization ID is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  // 1. Verify organization
  const org = await prisma.organization.findFirst({
    where: {
      id: targetOrgId,
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      state: true,
      country: true,
      pinCode: true,
    },
  });

  if (!org) {
    const error = new Error(`Organization with ID '${targetOrgId}' not found.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  // 2. Validate optional subscription_id
  let parsedSubId = null;
  if (body.subscription_id !== undefined && body.subscription_id !== null) {
    parsedSubId = Number(body.subscription_id);
    if (!Number.isInteger(parsedSubId) || parsedSubId <= 0) {
      const error = new Error("subscription_id must be a valid positive number.");
      error.statusCode = HTTP_BAD_REQUEST;
      throw error;
    }

    const subscription = await prisma.subscription.findFirst({
      where: {
        id: parsedSubId,
        organizationId: targetOrgId,
        deletedAt: null,
      },
    });

    if (!subscription) {
      const error = new Error(`Subscription with ID ${parsedSubId} not found for organization '${targetOrgId}'.`);
      error.statusCode = HTTP_NOT_FOUND;
      throw error;
    }
  }

  // 3. Process line items & calculations
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    const error = new Error("At least one line item is required in items.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const rawSubtotal = Number(
    rawItems.reduce((acc, item) => {
      const q = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
      const p = Number(item.unit_price) >= 0 ? Number(item.unit_price) : 0;
      return acc + q * p;
    }, 0).toFixed(2)
  );

  const subtotal = rawSubtotal;
  const requestedDiscount = Number((Number(body.discount) || 0).toFixed(2));
  const discount = Math.min(requestedDiscount, subtotal);
  const taxableAmount = Number(Math.max(0, subtotal - discount).toFixed(2));
  const discountFactor = subtotal > 0 ? taxableAmount / subtotal : 1;

  const processedItems = rawItems.map((item) => {
    const quantity = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
    const unitPrice = Number(item.unit_price) >= 0 ? Number(item.unit_price) : 0;
    const taxRate = item.tax_rate !== undefined ? Number(item.tax_rate) : 18;
    const itemSubtotal = Number((quantity * unitPrice).toFixed(2));
    const effectiveItemTaxable = Number((itemSubtotal * discountFactor).toFixed(2));
    const itemTaxAmount = Number(((effectiveItemTaxable * taxRate) / 100).toFixed(2));
    const itemTotal = Number((effectiveItemTaxable + itemTaxAmount).toFixed(2));

    return {
      description: item.description,
      quantity,
      unitPrice,
      taxRate,
      taxAmount: itemTaxAmount,
      totalAmount: itemTotal,
      subtotal: itemSubtotal,
    };
  });

  const totalTaxAmount = Number(processedItems.reduce((acc, it) => acc + it.taxAmount, 0).toFixed(2));
  const totalAmount = Number((taxableAmount + totalTaxAmount).toFixed(2));

  let invoiceDate = new Date();
  if (body.invoice_date) {
    const parsedDate = new Date(body.invoice_date);
    if (!isNaN(parsedDate.getTime())) {
      invoiceDate = parsedDate;
    }
  }

  let dueDate = null;
  if (body.due_date) {
    const parsedDueDate = new Date(body.due_date);
    if (!isNaN(parsedDueDate.getTime())) {
      dueDate = parsedDueDate;
    }
  }

  // 4. Save Invoice and InvoiceItems in transaction
  const result = await prisma.$transaction(async (tx) => {
    const invoice = await createInvoiceWithRetry(tx, {
      organizationId: targetOrgId,
      subscriptionId: parsedSubId,
      billingName: org.name || null,
      billingAddress: org.address || null,
      billingCity: org.city || null,
      billingState: org.state || null,
      billingCountry: org.country || null,
      billingPinCode: org.pinCode || null,
      billingPeriod: body.billing_period || "monthly",
      discount,
      notes: body.notes || null,
      currency: body.currency || "INR",
      amount: taxableAmount,
      taxAmount: totalTaxAmount,
      totalAmount,
      status: "unpaid",
      issuedAt: invoiceDate,
      dueDate,
    });

    const createdItems = await Promise.all(
      processedItems.map((it) =>
        tx.invoiceItem.create({
          data: {
            invoiceId: invoice.id,
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate,
            taxAmount: it.taxAmount,
            totalAmount: it.totalAmount,
          },
        })
      )
    );

    return { invoice, createdItems };
  });

  return {
    id: result.invoice.id,
    invoice_number: result.invoice.invoiceNumber,
    organization_id: targetOrgId,
    organization_name: org.name,
    subscription_id: parsedSubId,
    billing_period: result.invoice.billingPeriod,
    invoice_date: result.invoice.issuedAt ? result.invoice.issuedAt.toISOString().split("T")[0] : null,
    due_date: result.invoice.dueDate ? result.invoice.dueDate.toISOString().split("T")[0] : null,
    subtotal,
    discount,
    taxable_amount: taxableAmount,
    tax_amount: totalTaxAmount,
    total_amount: totalAmount,
    currency: result.invoice.currency || "INR",
    status: result.invoice.status,
    items: result.createdItems.map((it) => ({
      description: it.description,
      quantity: Number(it.quantity),
      unit_price: Number(it.unitPrice),
      tax_rate: Number(it.taxRate),
      tax_amount: Number(it.taxAmount),
      total: Number(it.totalAmount),
    })),
    created_at: result.invoice.createdAt.toISOString(),
  };
};

/**
 * GET /api/v1/billing/invoices
 * List invoices with filters and pagination
 */
export const getInvoicesRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page,
      size,
      limit,
      sort,
      search,
      status,
      organization_id,
      from_date,
      to_date,
      start_date,
      end_date,
      date_by,
    } = req.query || {};

    page = parseInt(page, 10) || 1;
    size = Math.min(100, Math.max(1, parseInt(size || limit, 10) || 10));
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      invoice_number: "invoiceNumber",
      billing_name: "billingName",
      billing_period: "billingPeriod",
      billing_period_start: "billingPeriodStart",
      billing_period_end: "billingPeriodEnd",
      discount: "discount",
      amount: "amount",
      tax_rate: "taxRate",
      tax_amount: "taxAmount",
      total_amount: "totalAmount",
      status: "status",
      issued_at: "issuedAt",
      invoice_date: "issuedAt",
      due_date: "dueDate",
      subscription_id: "subscriptionId",
      organization_id: "organizationId",
      created_at: "createdAt",
      updated_at: "updatedAt",
      deleted_at: "deletedAt",
    };

    const headers = req?.headers || req || {};
    const authOrgId = getOrganizationId(headers);
    const userRole = getRole(headers);
    const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

    const targetOrgId = isSuperAdmin
      ? (organization_id || authOrgId || null)
      : authOrgId;

    if (!targetOrgId && !isSuperAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    let orderBy = { issuedAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      deletedAt: null,
    };

    if (targetOrgId) {
      where.organizationId = targetOrgId;
    }

    if (status) {
      where.status = status;
    }

    const effectiveStartDate = start_date || from_date;
    const effectiveEndDate = end_date || to_date;
    const dateFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
      issued_at: "issuedAt",
      invoice_date: "issuedAt",
      due_date: "dueDate",
    };
    const targetDateField = (date_by && dateFieldMap[date_by]) ? dateFieldMap[date_by] : "issuedAt";

    if (effectiveStartDate || effectiveEndDate) {
      where[targetDateField] = {};
      if (effectiveStartDate) {
        const sDate = new Date(effectiveStartDate);
        if (!isNaN(sDate.getTime())) {
          where[targetDateField].gte = sDate;
        }
      }
      if (effectiveEndDate) {
        const eDate = new Date(effectiveEndDate);
        if (!isNaN(eDate.getTime())) {
          if (typeof effectiveEndDate === "string" && effectiveEndDate.length === 10) {
            eDate.setUTCHours(23, 59, 59, 999);
          }
          where[targetDateField].lte = eDate;
        }
      }
    }

    if (search?.trim()) {
      where.OR = [
        { invoiceNumber: { contains: search.trim(), mode: "insensitive" } },
        { organization: { name: { contains: search.trim(), mode: "insensitive" } } },
        { billingName: { contains: search.trim(), mode: "insensitive" } },
        { notes: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const total = await prisma.invoice.count({ where });

    const invoices = await prisma.invoice.findMany({
      where,
      skip,
      take: size,
      orderBy,
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        subscription: {
          select: {
            id: true,
            license: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        payment: {
          select: {
            id: true,
            paymentMethod: true,
            paymentDate: true,
            transactionId: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-issued_at");
      if (isSuperAdmin && organization_id) params.set("organization_id", organization_id);
      if (status) params.set("status", status);
      if (date_by) params.set("date_by", date_by);
      if (effectiveStartDate) params.set("start_date", effectiveStartDate);
      if (effectiveEndDate) params.set("end_date", effectiveEndDate);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      invoice_number: "INVOICE NUMBER",
      organization_id: "ORGANIZATION ID",
      organization_name: "ORGANIZATION NAME",
      billing_name: "BILLING NAME",
      subscription_id: "SUBSCRIPTION ID",
      billing_period: "BILLING PERIOD",
      invoice_date: "INVOICE DATE",
      due_date: "DUE DATE",
      amount: "AMOUNT",
      discount: "DISCOUNT",
      tax_rate: "TAX RATE (%)",
      tax_amount: "TAX AMOUNT",
      total_amount: "TOTAL AMOUNT",
      status: "STATUS",
      currency: "CURRENCY",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!invoices || invoices.length === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    const items = invoices.map((inv) => ({
      id: inv.id,
      invoice_number: inv.invoiceNumber,
      organization_id: inv.organizationId,
      organization_name: inv.organization?.name || inv.billingName || null,
      billing_name: inv.billingName || null,
      subscription_id: inv.subscriptionId || null,
      plan_name: inv.subscription?.license?.name || null,
      billing_period: inv.billingPeriod || "monthly",
      invoice_date: inv.issuedAt ? inv.issuedAt.toISOString().split("T")[0] : null,
      due_date: inv.dueDate ? inv.dueDate.toISOString().split("T")[0] : null,
      amount: Number(inv.amount),
      discount: Number(Number(inv.discount || 0).toFixed(2)),
      tax_rate: inv.taxRate ? Number(inv.taxRate) : 18.0,
      tax_amount: Number(inv.taxAmount),
      total_amount: Number(inv.totalAmount),
      status: inv.status,
      currency: inv.currency || "INR",
      payment_method: inv.payment?.paymentMethod || null,
      payment_date: inv.payment?.paymentDate ? inv.payment.paymentDate.toISOString() : null,
      created_at: inv.createdAt.toISOString(),
      updated_at: inv.updatedAt.toISOString(),
    }));

    await createAuditLog(context, {
      organizationId: targetOrgId || authOrgId,
      action: AUDIT_ACTIONS.INVOICE_VIEW,
      resourceType: "invoice",
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting invoices list:", error);
    throw error;
  }
};

/**
 * GET /api/v1/billing/invoices/:id
 * Retrieve full details of a specific invoice
 */
export const getInvoiceByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params || {};

  if (!id) {
    const error = new Error("Invoice ID is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const headers = req?.headers || req || {};
  const authOrgId = getOrganizationId(headers);
  const userRole = getRole(headers);
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

  const where = {
    deletedAt: null,
    OR: [{ id }, { invoiceNumber: id }],
  };

  if (!isSuperAdmin && authOrgId) {
    where.organizationId = authOrgId;
  }

  const invoice = await prisma.invoice.findFirst({
    where,
    include: {
      items: true,
      organization: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          state: true,
          country: true,
          pinCode: true,
        },
      },
      subscription: {
        include: {
          license: {
            select: {
              id: true,
              name: true,
              monthlyCost: true,
              yearlyCost: true,
            },
          },
        },
      },
      payment: {
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentDate: true,
          transactionId: true,
        },
      },
      transactions: {
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          createdAt: true,
          transactionId: true,
          orderId: true,
        },
      },
    },
  });

  if (!invoice) {
    const error = new Error(`Invoice with ID or Number '${id}' not found.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  const subtotal = invoice.items.reduce(
    (acc, it) => acc + Number(it.quantity) * Number(it.unitPrice),
    0
  );

  return {
    id: invoice.id,
    invoice_number: invoice.invoiceNumber,
    organization_id: invoice.organizationId,
    organization_name: invoice.organization?.name || invoice.billingName || null,
    subscription_id: invoice.subscriptionId || null,
    billing_period: invoice.billingPeriod || "monthly",
    invoice_date: invoice.issuedAt ? invoice.issuedAt.toISOString().split("T")[0] : null,
    due_date: invoice.dueDate ? invoice.dueDate.toISOString().split("T")[0] : null,
    subtotal: Number(subtotal.toFixed(2)),
    discount: Number(Number(invoice.discount || 0).toFixed(2)),
    taxable_amount: Number(Number(invoice.amount).toFixed(2)),
    tax_amount: Number(Number(invoice.taxAmount).toFixed(2)),
    total_amount: Number(Number(invoice.totalAmount).toFixed(2)),
    currency: invoice.currency || "INR",
    status: invoice.status,
    notes: invoice.notes || null,
    billing_snapshot: {
      name: invoice.billingName,
      address: invoice.billingAddress,
      city: invoice.billingCity,
      state: invoice.billingState,
      country: invoice.billingCountry,
      pin_code: invoice.billingPinCode,
      gstin: invoice.gstin,
    },
    items: (invoice.items || []).map((it) => ({
      id: it.id,
      description: it.description,
      quantity: Number(it.quantity),
      unit_price: Number(it.unitPrice),
      tax_rate: Number(it.taxRate),
      tax_amount: Number(it.taxAmount),
      total: Number(it.totalAmount),
    })),
    payment: invoice.payment
      ? {
          id: invoice.payment.id,
          status: invoice.payment.status,
          payment_method: invoice.payment.paymentMethod,
          payment_date: invoice.payment.paymentDate ? invoice.payment.paymentDate.toISOString() : null,
          transaction_id: invoice.payment.transactionId,
        }
      : null,
    transactions: (invoice.transactions || []).map((t) => ({
      id: t.id,
      status: t.status,
      payment_method: t.paymentMethod,
      transaction_id: t.transactionId,
      order_id: t.orderId,
      created_at: t.createdAt.toISOString(),
    })),
    created_at: invoice.createdAt.toISOString(),
  };
};

/**
 * GET /api/v1/billing/transactions/:id
 * Retrieve comprehensive details of a single transaction by ID, transactionId, or orderId
 */
export const getTransactionByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params || {};

  if (!id) {
    const error = new Error("Transaction ID is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const headers = req?.headers || req || {};
  const authOrgId = getOrganizationId(headers);
  const userRole = getRole(headers);
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

  const where = {
    deletedAt: null,
    OR: [
      { id },
      { transactionId: id },
      { orderId: id },
    ],
  };

  if (!isSuperAdmin && authOrgId) {
    where.organizationId = authOrgId;
  }

  const transaction = await prisma.transaction.findFirst({
    where,
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          state: true,
          country: true,
          pinCode: true,
        },
      },
      subscription: {
        include: {
          license: {
            select: {
              id: true,
              name: true,
              monthlyCost: true,
              yearlyCost: true,
            },
          },
        },
      },
      invoice: {
        include: {
          items: true,
        },
      },
      payment: {
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentDate: true,
          transactionId: true,
          amount: true,
          taxRate: true,
          taxAmount: true,
          totalAmount: true,
          idempotencyKey: true,
        },
      },
    },
  });

  if (!transaction) {
    const error = new Error(`Transaction with ID or reference '${id}' not found.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  return {
    id: transaction.id,
    transaction_id: transaction.transactionId || transaction.id,
    order_id: transaction.orderId || null,
    organization_id: transaction.organizationId,
    organization_name: transaction.organization?.name || null,
    subscription_id: transaction.subscriptionId || null,
    invoice_id: transaction.invoiceId || null,
    payment_id: transaction.paymentId || transaction.payment?.id || null,

    amount: Number(transaction.amount || 0),
    tax_rate: transaction.taxRate ? Number(transaction.taxRate) : 18.0,
    tax_amount: Number(transaction.taxAmount || 0),
    total_amount: Number(transaction.totalAmount || 0),

    payment_method: transaction.paymentMethod || null,
    status: transaction.status,
    failure_reason: transaction.failureReason || null,
    metadata: transaction.metadata || null,

    organization: transaction.organization
      ? {
          id: transaction.organization.id,
          name: transaction.organization.name,
          address: transaction.organization.address,
          city: transaction.organization.city,
          state: transaction.organization.state,
          country: transaction.organization.country,
          pin_code: transaction.organization.pinCode,
        }
      : null,

    subscription: transaction.subscription
      ? {
          id: transaction.subscription.id,
          status: transaction.subscription.status,
          period: transaction.subscription.period,
          start_date: transaction.subscription.startDate ? transaction.subscription.startDate.toISOString() : null,
          end_date: transaction.subscription.endDate ? transaction.subscription.endDate.toISOString() : null,
          plan: transaction.subscription.license
            ? {
                id: transaction.subscription.license.id,
                name: transaction.subscription.license.name,
                monthly_cost: Number(transaction.subscription.license.monthlyCost || 0),
                yearly_cost: Number(transaction.subscription.license.yearlyCost || 0),
              }
            : null,
        }
      : null,

    invoice: transaction.invoice
      ? {
          id: transaction.invoice.id,
          invoice_number: transaction.invoice.invoiceNumber,
          billing_name: transaction.invoice.billingName,
          amount: Number(transaction.invoice.amount),
          tax_rate: Number(transaction.invoice.taxRate || 18.0),
          tax_amount: Number(transaction.invoice.taxAmount || 0),
          total_amount: Number(transaction.invoice.totalAmount || 0),
          status: transaction.invoice.status,
          issued_at: transaction.invoice.issuedAt ? transaction.invoice.issuedAt.toISOString() : null,
          due_date: transaction.invoice.dueDate ? transaction.invoice.dueDate.toISOString() : null,
          items: (transaction.invoice.items || []).map((it) => ({
            id: it.id,
            description: it.description,
            quantity: Number(it.quantity),
            unit_price: Number(it.unitPrice),
            tax_rate: Number(it.taxRate),
            tax_amount: Number(it.taxAmount),
            total_amount: Number(it.totalAmount),
          })),
        }
      : null,

    payment: transaction.payment
      ? {
          id: transaction.payment.id,
          status: transaction.payment.status,
          payment_method: transaction.payment.paymentMethod,
          payment_date: transaction.payment.paymentDate ? transaction.payment.paymentDate.toISOString() : null,
          transaction_id: transaction.payment.transactionId,
          amount: Number(transaction.payment.amount),
          tax_rate: Number(transaction.payment.taxRate || 18.0),
          tax_amount: Number(transaction.payment.taxAmount || 0),
          total_amount: Number(transaction.payment.totalAmount || 0),
          idempotency_key: transaction.payment.idempotencyKey || null,
        }
      : null,

    payment_date: transaction.payment?.paymentDate
      ? transaction.payment.paymentDate.toISOString()
      : transaction.createdAt.toISOString(),
    transaction_date: transaction.createdAt.toISOString(),
    created_at: transaction.createdAt.toISOString(),
    updated_at: transaction.updatedAt.toISOString(),
  };
};

/**
 * GET /api/v1/billing/payments
 * Retrieve paginated payment records with multi-tenant filtering & columns metadata
 */
export const getPaymentsRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page,
      size,
      limit,
      sort,
      search,
      status,
      payment_method,
      organization_id,
      from_date,
      to_date,
      start_date,
      end_date,
      date_by,
    } = req.query || {};

    page = parseInt(page, 10) || 1;
    size = Math.min(100, Math.max(1, parseInt(size || limit, 10) || 10));
    const skip = (page - 1) * size;

    const sortFieldMap = {
      id: "id",
      payment_id: "id",
      amount: "amount",
      tax_rate: "taxRate",
      tax_amount: "taxAmount",
      total_amount: "totalAmount",
      payment_method: "paymentMethod",
      status: "status",
      transaction_id: "transactionId",
      invoice_id: "invoiceId",
      invoice_number: "invoiceNumber",
      idempotency_key: "idempotencyKey",
      payment_date: "paymentDate",
      subscription_id: "subscriptionId",
      organization_id: "organizationId",
      created_at: "createdAt",
      updated_at: "updatedAt",
      deleted_at: "deletedAt",
    };

    const headers = req?.headers || req || {};
    const authOrgId = getOrganizationId(headers);
    const userRole = getRole(headers);
    const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

    const targetOrgId = isSuperAdmin
      ? (organization_id || authOrgId || null)
      : authOrgId;

    if (!targetOrgId && !isSuperAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    let orderBy = { paymentDate: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      deletedAt: null,
    };

    if (targetOrgId) {
      where.organizationId = targetOrgId;
    }

    if (status) {
      where.status = status;
    }

    if (payment_method) {
      where.paymentMethod = payment_method;
    }

    const effectiveStartDate = start_date || from_date;
    const effectiveEndDate = end_date || to_date;
    const dateFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
      payment_date: "paymentDate",
    };
    const targetDateField = (date_by && dateFieldMap[date_by]) ? dateFieldMap[date_by] : "paymentDate";

    if (effectiveStartDate || effectiveEndDate) {
      where[targetDateField] = {};
      if (effectiveStartDate) {
        const sDate = new Date(effectiveStartDate);
        if (!isNaN(sDate.getTime())) {
          where[targetDateField].gte = sDate;
        }
      }
      if (effectiveEndDate) {
        const eDate = new Date(effectiveEndDate);
        if (!isNaN(eDate.getTime())) {
          if (typeof effectiveEndDate === "string" && effectiveEndDate.length === 10) {
            eDate.setUTCHours(23, 59, 59, 999);
          }
          where[targetDateField].lte = eDate;
        }
      }
    }

    if (search?.trim()) {
      where.OR = [
        { transactionId: { contains: search.trim(), mode: "insensitive" } },
        { invoiceNumber: { contains: search.trim(), mode: "insensitive" } },
        { idempotencyKey: { contains: search.trim(), mode: "insensitive" } },
        { organization: { name: { contains: search.trim(), mode: "insensitive" } } },
        { invoice: { billingName: { contains: search.trim(), mode: "insensitive" } } },
      ];
    }

    const total = await prisma.payment.count({ where });

    const payments = await prisma.payment.findMany({
      where,
      skip,
      take: size,
      orderBy,
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        subscription: {
          select: {
            id: true,
            status: true,
            period: true,
            license: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
          },
        },
      },
    });

    const lastPage = Math.ceil(total / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-payment_date");
      if (isSuperAdmin && organization_id) params.set("organization_id", organization_id);
      if (status) params.set("status", status);
      if (payment_method) params.set("payment_method", payment_method);
      if (date_by) params.set("date_by", date_by);
      if (effectiveStartDate) params.set("start_date", effectiveStartDate);
      if (effectiveEndDate) params.set("end_date", effectiveEndDate);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      id: "ID",
      payment_id: "PAYMENT ID",
      transaction_id: "TRANSACTION ID",
      invoice_id: "INVOICE ID",
      invoice_number: "INVOICE NUMBER",
      organization_id: "ORGANIZATION ID",
      organization_name: "ORGANIZATION NAME",
      subscription_id: "SUBSCRIPTION ID",
      plan_name: "PLAN",
      amount: "AMOUNT",
      tax_rate: "TAX RATE (%)",
      tax_amount: "TAX AMOUNT",
      total_amount: "TOTAL AMOUNT",
      payment_method: "PAYMENT METHOD",
      status: "STATUS",
      idempotency_key: "IDEMPOTENCY KEY",
      payment_date: "PAYMENT DATE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    if (!payments || payments.length === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    const items = payments.map((p) => ({
      id: p.id,
      payment_id: p.id,
      transaction_id: p.transactionId || null,
      invoice_id: p.invoiceId || p.invoice?.id || null,
      invoice_number: p.invoiceNumber || p.invoice?.invoiceNumber || null,
      organization_id: p.organizationId,
      organization_name: p.organization?.name || null,
      subscription_id: p.subscriptionId || null,
      plan_name: p.subscription?.license?.name || null,

      amount: Number(p.amount || 0),
      tax_rate: p.taxRate ? Number(p.taxRate) : 18.0,
      tax_amount: Number(p.taxAmount || 0),
      total_amount: Number(p.totalAmount || 0),

      payment_method: p.paymentMethod || null,
      status: p.status,
      idempotency_key: p.idempotencyKey || null,

      payment_date: p.paymentDate ? p.paymentDate.toISOString() : p.createdAt.toISOString(),
      created_at: p.createdAt.toISOString(),
      updated_at: p.updatedAt.toISOString(),
    }));

    await createAuditLog(context, {
      organizationId: targetOrgId || authOrgId,
      action: AUDIT_ACTIONS.PAYMENT_VIEW,
      resourceType: "payment",
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting payments list:", error);
    throw error;
  }
};

/**
 * GET /api/v1/billing/payments/:id
 * Retrieve comprehensive details of a single payment by ID, transactionId, idempotencyKey, or invoiceNumber
 */
export const getPaymentByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params || {};

  if (!id) {
    const error = new Error("Payment ID is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const headers = req?.headers || req || {};
  const authOrgId = getOrganizationId(headers);
  const userRole = getRole(headers);
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

  const where = {
    deletedAt: null,
    OR: [
      { id },
      { transactionId: id },
      { idempotencyKey: id },
      { invoiceNumber: id },
      { invoiceId: id },
    ],
  };

  if (!isSuperAdmin && authOrgId) {
    where.organizationId = authOrgId;
  }

  const payment = await prisma.payment.findFirst({
    where,
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          state: true,
          country: true,
          pinCode: true,
        },
      },
      subscription: {
        include: {
          license: {
            select: {
              id: true,
              name: true,
              monthlyCost: true,
              yearlyCost: true,
            },
          },
        },
      },
      invoice: {
        include: {
          items: true,
        },
      },
      transactions: {
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          transactionId: true,
          orderId: true,
          failureReason: true,
          createdAt: true,
        },
      },
      renewHistories: {
        select: {
          id: true,
          period: true,
          startDate: true,
          endDate: true,
          amount: true,
          taxRate: true,
          taxAmount: true,
          totalAmount: true,
          createdAt: true,
        },
      },
      refunds: {
        select: {
          id: true,
          amount: true,
          reason: true,
          status: true,
          transactionId: true,
          createdAt: true,
        },
      },
    },
  });

  if (!payment) {
    const error = new Error(`Payment with ID or reference '${id}' not found.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  return {
    id: payment.id,
    payment_id: payment.id,
    transaction_id: payment.transactionId || null,
    idempotency_key: payment.idempotencyKey || null,
    organization_id: payment.organizationId,
    organization_name: payment.organization?.name || null,
    subscription_id: payment.subscriptionId || null,
    invoice_id: payment.invoiceId || payment.invoice?.id || null,
    invoice_number: payment.invoiceNumber || payment.invoice?.invoiceNumber || null,

    amount: Number(payment.amount || 0),
    tax_rate: payment.taxRate ? Number(payment.taxRate) : 18.0,
    tax_amount: Number(payment.taxAmount || 0),
    total_amount: Number(payment.totalAmount || 0),

    payment_method: payment.paymentMethod || null,
    status: payment.status,
    payment_date: payment.paymentDate ? payment.paymentDate.toISOString() : payment.createdAt.toISOString(),

    organization: payment.organization
      ? {
          id: payment.organization.id,
          name: payment.organization.name,
          address: payment.organization.address,
          city: payment.organization.city,
          state: payment.organization.state,
          country: payment.organization.country,
          pin_code: payment.organization.pinCode,
        }
      : null,

    subscription: payment.subscription
      ? {
          id: payment.subscription.id,
          status: payment.subscription.status,
          period: payment.subscription.period,
          start_date: payment.subscription.startDate ? payment.subscription.startDate.toISOString() : null,
          end_date: payment.subscription.endDate ? payment.subscription.endDate.toISOString() : null,
          plan: payment.subscription.license
            ? {
                id: payment.subscription.license.id,
                name: payment.subscription.license.name,
                monthly_cost: Number(payment.subscription.license.monthlyCost || 0),
                yearly_cost: Number(payment.subscription.license.yearlyCost || 0),
              }
            : null,
        }
      : null,

    invoice: payment.invoice
      ? {
          id: payment.invoice.id,
          invoice_number: payment.invoice.invoiceNumber,
          billing_name: payment.invoice.billingName,
          billing_period: payment.invoice.billingPeriod || null,
          amount: Number(payment.invoice.amount),
          tax_rate: Number(payment.invoice.taxRate || 18.0),
          tax_amount: Number(payment.invoice.taxAmount || 0),
          total_amount: Number(payment.invoice.totalAmount || 0),
          status: payment.invoice.status,
          issued_at: payment.invoice.issuedAt ? payment.invoice.issuedAt.toISOString() : null,
          due_date: payment.invoice.dueDate ? payment.invoice.dueDate.toISOString() : null,
          items: (payment.invoice.items || []).map((it) => ({
            id: it.id,
            description: it.description,
            quantity: Number(it.quantity),
            unit_price: Number(it.unitPrice),
            tax_rate: Number(it.taxRate),
            tax_amount: Number(it.taxAmount),
            total_amount: Number(it.totalAmount),
          })),
        }
      : null,

    transactions: (payment.transactions || []).map((t) => ({
      id: t.id,
      status: t.status,
      payment_method: t.paymentMethod,
      transaction_id: t.transactionId,
      order_id: t.orderId,
      failure_reason: t.failureReason || null,
      created_at: t.createdAt.toISOString(),
    })),

    renew_histories: (payment.renewHistories || []).map((r) => ({
      id: r.id,
      period: r.period,
      start_date: r.startDate ? r.startDate.toISOString() : null,
      end_date: r.endDate ? r.endDate.toISOString() : null,
      amount: r.amount ? Number(r.amount) : null,
      tax_rate: r.taxRate ? Number(r.taxRate) : null,
      tax_amount: r.taxAmount ? Number(r.taxAmount) : null,
      total_amount: r.totalAmount ? Number(r.totalAmount) : null,
      created_at: r.createdAt.toISOString(),
    })),

    refunds: (payment.refunds || []).map((ref) => ({
      id: ref.id,
      amount: Number(ref.amount),
      reason: ref.reason || null,
      status: ref.status,
      transaction_id: ref.transactionId || null,
      created_at: ref.createdAt.toISOString(),
    })),

    created_at: payment.createdAt.toISOString(),
    updated_at: payment.updatedAt.toISOString(),
  };
};

/**
 * GET /api/v1/billing/payments/reconciliation
 * Financial audit & payment reconciliation summary and transaction list
 */
export const getPaymentReconciliationRepo = async (context) => {
  const { req } = context;
  try {
    let {
      page,
      size,
      limit,
      sort,
      search,
      status,
      payment_method,
      organization_id,
      from_date,
      to_date,
      start_date,
      end_date,
      date_by,
    } = req.query || {};

    page = parseInt(page, 10) || 1;
    size = Math.min(100, Math.max(1, parseInt(size || limit, 10) || 10));
    const skip = (page - 1) * size;

    const headers = req?.headers || req || {};
    const userId = getUserId(headers);
    const authOrgId = getOrganizationId(headers);
    const userRole = getRole(headers);
    const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

    // 1. Client Prohibition Guard
    if (userId) {
      const user = await prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { isClient: true },
      });
      if (user?.isClient === true) {
        const error = new Error("Clients are not permitted to access financial reconciliation.");
        error.statusCode = HTTP_FORBIDDEN;
        throw error;
      }
    }

    // 2. Organization Data Isolation
    const targetOrgId = isSuperAdmin
      ? (organization_id || authOrgId || null)
      : authOrgId;

    if (!targetOrgId && !isSuperAdmin) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required for reconciliation.",
      };
    }

    const sortFieldMap = {
      id: "id",
      payment_id: "id",
      amount: "amount",
      total_amount: "totalAmount",
      payment_method: "paymentMethod",
      status: "status",
      transaction_id: "transactionId",
      invoice_number: "invoiceNumber",
      payment_date: "paymentDate",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { paymentDate: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];
      if (prismaField) {
        orderBy = { [prismaField]: order };
      } else {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }
    }

    const where = {
      deletedAt: null,
    };

    if (targetOrgId) {
      where.organizationId = targetOrgId;
    }

    if (payment_method) {
      where.paymentMethod = payment_method;
    }

    const effectiveStartDate = start_date || from_date;
    const effectiveEndDate = end_date || to_date;
    const dateFieldMap = {
      created_at: "createdAt",
      updated_at: "updatedAt",
      payment_date: "paymentDate",
    };
    const targetDateField = (date_by && dateFieldMap[date_by]) ? dateFieldMap[date_by] : "paymentDate";

    if (effectiveStartDate || effectiveEndDate) {
      where[targetDateField] = {};
      if (effectiveStartDate) {
        const sDate = new Date(effectiveStartDate);
        if (!isNaN(sDate.getTime())) {
          where[targetDateField].gte = sDate;
        }
      }
      if (effectiveEndDate) {
        const eDate = new Date(effectiveEndDate);
        if (!isNaN(eDate.getTime())) {
          if (typeof effectiveEndDate === "string" && effectiveEndDate.length === 10) {
            eDate.setUTCHours(23, 59, 59, 999);
          }
          where[targetDateField].lte = eDate;
        }
      }
    }

    if (search?.trim()) {
      where.OR = [
        { transactionId: { contains: search.trim(), mode: "insensitive" } },
        { invoiceNumber: { contains: search.trim(), mode: "insensitive" } },
        { idempotencyKey: { contains: search.trim(), mode: "insensitive" } },
        { organization: { name: { contains: search.trim(), mode: "insensitive" } } },
        { invoice: { billingName: { contains: search.trim(), mode: "insensitive" } } },
      ];
    }

    // 3. Fetch all matching payments to compute global summary metrics and apply sort
    const allPayments = await prisma.payment.findMany({
      where,
      orderBy,
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            status: true,
          },
        },
      },
    });

    let totalMatched = 0;
    let totalUnmatched = 0;
    let totalFailed = 0;
    let totalAmountSum = 0;

    const processedItems = allPayments.map((p) => {
      const receivedAmount = Number(p.totalAmount || 0);
      const expectedAmount = p.invoice?.totalAmount
        ? Number(p.invoice.totalAmount)
        : Number(p.totalAmount || 0);

      const difference = Number((expectedAmount - receivedAmount).toFixed(2));

      let reconStatus = "matched";
      if (p.status === "failed") {
        reconStatus = "failed";
        totalFailed += 1;
      } else if (difference === 0 && p.status === "completed") {
        reconStatus = "matched";
        totalMatched += 1;
      } else {
        reconStatus = "unmatched";
        totalUnmatched += 1;
      }

      totalAmountSum += receivedAmount;

      return {
        payment_id: p.id,
        transaction_id: p.transactionId || null,
        organization_id: p.organizationId,
        organization_name: p.organization?.name || null,
        invoice_number: p.invoiceNumber || p.invoice?.invoiceNumber || null,
        expected_amount: expectedAmount,
        received_amount: receivedAmount,
        difference,
        status: reconStatus,
        payment_status: p.status,
        is_payment_completed: p.status === "completed",
        payment_method: p.paymentMethod || null,
        payment_date: p.paymentDate ? p.paymentDate.toISOString() : p.createdAt.toISOString(),
      };
    }); 

    const summary = {
      total_transactions: allPayments.length,
      matched: totalMatched,
      unmatched: totalUnmatched,
      failed: totalFailed,
      total_amount: Number(totalAmountSum.toFixed(2)),
    };

    // 4. Filter by status if requested
    let filteredTransactions = processedItems;
    if (status && status !== "all") {
      const targetStatus = status === "unreconciled" ? "unmatched" : status;
      filteredTransactions = processedItems.filter((it) => it.status === targetStatus);
    }

    // 5. Apply pagination
    const paginatedTransactions = filteredTransactions.slice(skip, skip + size);
    const lastPage = Math.ceil(filteredTransactions.length / size) || 1;

    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "-payment_date");
      if (isSuperAdmin && organization_id) params.set("organization_id", organization_id);
      if (status) params.set("status", status);
      if (payment_method) params.set("payment_method", payment_method);
      if (date_by) params.set("date_by", date_by);
      if (effectiveStartDate) params.set("start_date", effectiveStartDate);
      if (effectiveEndDate) params.set("end_date", effectiveEndDate);
      if (search?.trim()) params.set("search", search.trim());
      return `?${params.toString()}`;
    };

    const columns = {
      payment_id: "PAYMENT ID",
      transaction_id: "TRANSACTION ID",
      organization_id: "ORGANIZATION ID",
      organization_name: "ORGANIZATION NAME",
      invoice_number: "INVOICE NUMBER",
      expected_amount: "EXPECTED AMOUNT",
      received_amount: "RECEIVED AMOUNT",
      difference: "DIFFERENCE",
      status: "RECONCILIATION STATUS",
      payment_status: "PAYMENT STATUS",
      payment_method: "PAYMENT METHOD",
      payment_date: "PAYMENT DATE",
    };

    await createAuditLog(context, {
      organizationId: targetOrgId || authOrgId,
      action: AUDIT_ACTIONS.RECONCILIATION_VIEW,
      resourceType: "reconciliation",
      metadata: { page, size, total: filteredTransactions.length },
    });

    return {
      summary,
      pagination: {
        current_page: page,
        per_page: size,
        total: filteredTransactions.length,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items: paginatedTransactions,
      // transactions: paginatedTransactions,
      columns,
    };
  } catch (error) {
    console.error("Error getting payment reconciliation:", error);
    throw error;
  }
};

/**
 * GET /api/v1/billing/payments/reconciliation/:id
 * Retrieve detailed financial audit reconciliation report for a single payment
 */
export const getPaymentReconciliationByIdRepo = async (context) => {
  const { req } = context;
  const { id } = req.params || {};

  if (!id) {
    const error = new Error("Payment ID or reference is required.");
    error.statusCode = HTTP_BAD_REQUEST;
    throw error;
  }

  const headers = req?.headers || req || {};
  const userId = getUserId(headers);
  const authOrgId = getOrganizationId(headers);
  const userRole = getRole(headers);
  const isSuperAdmin = userRole === "super-admin" || userRole === "superadmin";

  // 1. Client Prohibition Guard
  if (userId) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { isClient: true },
    });
    if (user?.isClient === true) {
      const error = new Error("Clients are not permitted to access financial reconciliation.");
      error.statusCode = HTTP_FORBIDDEN;
      throw error;
    }
  }

  // 2. Organization Isolation
  const where = {
    deletedAt: null,
    OR: [
      { id },
      { transactionId: id },
      { idempotencyKey: id },
      { invoiceNumber: id },
      { invoiceId: id },
    ],
  };

  if (!isSuperAdmin && authOrgId) {
    where.organizationId = authOrgId;
  }

  const payment = await prisma.payment.findFirst({
    where,
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          address: true,
          city: true,
          state: true,
          country: true,
          pinCode: true,
        },
      },
      subscription: {
        include: {
          license: {
            select: {
              id: true,
              name: true,
              monthlyCost: true,
              yearlyCost: true,
            },
          },
        },
      },
      invoice: {
        include: {
          items: true,
        },
      },
      transactions: {
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          transactionId: true,
          orderId: true,
          failureReason: true,
          createdAt: true,
        },
      },
    },
  });

  if (!payment) {
    const error = new Error(`Payment with ID or reference '${id}' not found.`);
    error.statusCode = HTTP_NOT_FOUND;
    throw error;
  }

  const receivedAmount = Number(payment.totalAmount || 0);
  const expectedAmount = payment.invoice?.totalAmount
    ? Number(payment.invoice.totalAmount)
    : Number(payment.totalAmount || 0);

  const difference = Number((expectedAmount - receivedAmount).toFixed(2));

  const discrepancy_reasons = [];
  if (payment.status === "failed") {
    discrepancy_reasons.push("Payment is marked as failed.");
  }
  if (!payment.invoice) {
    discrepancy_reasons.push("No linked invoice found for this payment record.");
  }
  if (difference !== 0) {
    discrepancy_reasons.push(
      `Amount mismatch: expected ₹${expectedAmount.toFixed(2)}, received ₹${receivedAmount.toFixed(2)} (difference: ₹${difference.toFixed(2)})`
    );
  }

  let reconStatus = "matched";
  if (payment.status === "failed") {
    reconStatus = "failed";
  } else if (difference === 0 && payment.status === "completed") {
    reconStatus = "matched";
  } else {
    reconStatus = "unmatched";
  }

  return {
    payment_id: payment.id,
    transaction_id: payment.transactionId || null,
    idempotency_key: payment.idempotencyKey || null,
    organization_id: payment.organizationId,
    organization_name: payment.organization?.name || null,
    subscription_id: payment.subscriptionId || null,
    invoice_id: payment.invoiceId || payment.invoice?.id || null,
    invoice_number: payment.invoiceNumber || payment.invoice?.invoiceNumber || null,
    expected_amount: expectedAmount,
    received_amount: receivedAmount,
    difference,
    status: reconStatus,
    payment_status: payment.status,
    is_payment_completed: payment.status === "completed",
    discrepancy_reasons,
    breakdown: {
      expected_subtotal: payment.invoice?.amount ? Number(payment.invoice.amount) : null,
      expected_tax_rate: payment.invoice?.taxRate ? Number(payment.invoice.taxRate) : Number(payment.taxRate || 18),
      expected_tax_amount: payment.invoice?.taxAmount ? Number(payment.invoice.taxAmount) : null,
      expected_total: expectedAmount,
      received_amount: receivedAmount,
      received_tax_amount: payment.taxAmount ? Number(payment.taxAmount) : 0,
    },
    payment_method: payment.paymentMethod || null,
    payment_date: payment.paymentDate ? payment.paymentDate.toISOString() : payment.createdAt.toISOString(),

    organization: payment.organization
      ? {
          id: payment.organization.id,
          name: payment.organization.name,
          address: payment.organization.address,
          city: payment.organization.city,
          state: payment.organization.state,
          country: payment.organization.country,
          pin_code: payment.organization.pinCode,
        }
      : null,
    invoice: payment.invoice
      ? {
          id: payment.invoice.id,
          invoice_number: payment.invoice.invoiceNumber,
          billing_name: payment.invoice.billingName,
          status: payment.invoice.status,
          issued_at: payment.invoice.issuedAt ? payment.invoice.issuedAt.toISOString() : null,
          due_date: payment.invoice.dueDate ? payment.invoice.dueDate.toISOString() : null,
          items: (payment.invoice.items || []).map((it) => ({
            id: it.id,
            description: it.description,
            quantity: Number(it.quantity),
            unit_price: Number(it.unitPrice),
            tax_rate: Number(it.taxRate),
            tax_amount: Number(it.taxAmount),
            total_amount: Number(it.totalAmount),
          })),
        }
      : null,
    transactions: (payment.transactions || []).map((t) => ({
      id: t.id,
      status: t.status,
      payment_method: t.paymentMethod,
      transaction_id: t.transactionId,
      order_id: t.orderId,
      failure_reason: t.failureReason || null,
      created_at: t.createdAt.toISOString(),
    })),
    created_at: payment.createdAt.toISOString(),
    updated_at: payment.updatedAt.toISOString(),
  };
};


