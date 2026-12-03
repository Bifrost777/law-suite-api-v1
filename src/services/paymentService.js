// =============================================================================
// RAZORPAY PAYMENT SERVICE — BOILERPLATE (Commented Out)
// =============================================================================
// Uncomment and configure when you're ready to integrate Razorpay.
// Install the SDK first:  npm install razorpay
//
// import Razorpay from "razorpay";
// import crypto from "crypto";
//
// const razorpay = new Razorpay({
//   key_id: process.env.RAZORPAY_KEY_ID,
//   key_secret: process.env.RAZORPAY_KEY_SECRET,
// });
//
// /**
//  * Create a Razorpay order
//  * @param {Object} params
//  * @param {number} params.amount   - Amount in paise (e.g. 50000 = ₹500)
//  * @param {string} params.currency - Currency code (default: "INR")
//  * @param {string} params.receipt  - Unique receipt ID (e.g. company_id or order_id)
//  * @param {Object} params.notes    - Optional metadata { plan_id, company_id, ... }
//  * @returns {Promise<Object>} Razorpay order object
//  */
// export const createOrder = async ({ amount, currency = "INR", receipt, notes = {} }) => {
//   try {
//     const order = await razorpay.orders.create({
//       amount,
//       currency,
//       receipt,
//       notes,
//     });
//     return order;
//   } catch (error) {
//     console.error("Razorpay createOrder error:", error);
//     throw { status: 500, message: "Failed to create payment order." };
//   }
// };
//
// /**
//  * Verify Razorpay payment signature
//  * @param {Object} params
//  * @param {string} params.razorpay_order_id
//  * @param {string} params.razorpay_payment_id
//  * @param {string} params.razorpay_signature
//  * @returns {boolean} true if signature is valid
//  */
// export const verifyPayment = ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
//   const body = razorpay_order_id + "|" + razorpay_payment_id;
//   const expectedSignature = crypto
//     .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
//     .update(body)
//     .digest("hex");
//
//   return expectedSignature === razorpay_signature;
// };
//
// /**
//  * Webhook handler — call this from a POST route (e.g. /api/v1/payments/webhook)
//  * Razorpay sends events like "payment.captured", "payment.failed", etc.
//  *
//  * @param {Object} req - Express request object
//  * @returns {Object} { event, payload }
//  */
// export const handleWebhook = (req) => {
//   const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
//   const signature = req.headers["x-razorpay-signature"];
//
//   const expectedSignature = crypto
//     .createHmac("sha256", secret)
//     .update(JSON.stringify(req.body))
//     .digest("hex");
//
//   if (expectedSignature !== signature) {
//     throw { status: 400, message: "Invalid webhook signature." };
//   }
//
//   const event = req.body.event;
//   const payload = req.body.payload;
//
//   // Handle specific events:
//   // switch (event) {
//   //   case "payment.captured":
//   //     // Activate the company's plan subscription
//   //     // await activateSubscription(payload.payment.entity.notes);
//   //     break;
//   //   case "payment.failed":
//   //     // Log failure, notify admin
//   //     break;
//   //   default:
//   //     console.log("Unhandled Razorpay event:", event);
//   // }
//
//   return { event, payload };
// };
//
// =============================================================================
// ENV VARIABLES TO ADD (in .env.development / .env.production):
// =============================================================================
// RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
// RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
// RAZORPAY_WEBHOOK_SECRET=xxxxxxxxxxxxxxxxxxxx
// =============================================================================
