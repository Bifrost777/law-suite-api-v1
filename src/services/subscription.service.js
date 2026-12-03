import crypto from "crypto";
import {
  addPaymentHistory,
  activateSubscription,
  createPayment,
  createSubscription,
  findPaymentByTransaction,
  updatePaymentStatus,
} from "../repository/subscriptionRepository.js";
import { createOrder, verifySignature } from "./razorpay.service.js";

export const makeOrderService = async ({
  organizationId,
  licenseId,
  amount,
  currency,
  paymentMethod,
  taxRate,
  taxAmount,
  numberOfLicenses,
  period,
}) => {
  const totalAmount = (amount || 0) + (taxAmount || 0);
  const subscription = await createSubscription({
    organizationId,
    licenseId,
    period,
    amount,
    taxRate,
    taxAmount,
    totalAmount,
  });
  const order = await createOrder({
    amount: Math.round(totalAmount * 100),
    currency,
    receipt: `receipt_${crypto.randomBytes(10).toString("hex")}`,
    notes: {
      subscriptionId: subscription.id,
      organizationId,
      licenseId,
      numberOfLicenses,
    },
  });

  const payment = await createPayment({
    subscriptionId: subscription.id,
    organizationId,
    amount,
    totalAmount,
    taxRate,
    taxAmount,
    paymentMethod,
    transactionId: order.id,
  });

  return { order, payment, subscription };
};

export const makePaymentService = async ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  paymentMethod,
}) => {
  const payment = await findPaymentByTransaction(razorpayOrderId);
  if (!payment) {
    throw { status: 404, message: "Payment record not found" };
  }

  // Idempotency: if already completed, return as is
  if (payment.status === "completed") {
    return { payment, subscription: payment.subscription };
  }

  const isValid = verifySignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!isValid) {
    await updatePaymentStatus({
      paymentId: payment.id,
      status: "failed",
      transactionId: razorpayPaymentId,
    });
    throw { status: 400, message: "Invalid Razorpay signature" };
  }

  const updatedPayment = await updatePaymentStatus({
    paymentId: payment.id,
    status: "completed",
    transactionId: razorpayPaymentId,
  });

  await addPaymentHistory({
    organizationId: payment.organizationId,
    subscriptionId: payment.subscriptionId,
  });

  const subscription = await activateSubscription(payment.subscriptionId);

  return { payment: updatedPayment, subscription };
};
