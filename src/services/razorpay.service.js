import Razorpay from "razorpay";
import crypto from "crypto";

const getClient = () => {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret) {
    throw { status: 500, message: "Razorpay keys are not configured in environment variables" };
  }

  return new Razorpay({ key_id, key_secret });
};

export const createOrder = async ({ amount, currency = "INR", receipt, notes }) => {
  try {
    const client = getClient();
    return await client.orders.create({ amount, currency, receipt, notes });
  } catch (error) {
    console.error("Razorpay createOrder error:", error);
    const message =
      error?.error?.description ||
      error?.message ||
      "Failed to create Razorpay order";
    const statusCode = error?.statusCode || error?.status || 500;
    throw { status: statusCode, message };
  }
};

export const verifySignature = ({ orderId, paymentId, signature }) => {
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_secret) {
    throw { status: 500, message: "Razorpay key secret is not configured" };
  }

  const hmac = crypto
    .createHmac("sha256", key_secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return hmac === signature;
};

export const getPublicKey = () => process.env.RAZORPAY_KEY_ID;
