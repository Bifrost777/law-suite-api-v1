import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import {
  validatePaymentOrder,
  validatePaymentVerify,
} from "../models/subscriptionModel.js";
import * as subscriptionRepository from "../repository/subscriptionRepository.js";

export const createPaymentOrder = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePaymentOrder(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.paymentOrderRepo(context);
    return response(context, HTTP_CREATED, "Order created successfully.", data);
  } catch (error) {
    console.log("Error creating payment order:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const verifyPayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePaymentVerify(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.verifyPaymentRepo(context);
    return response(context, HTTP_OK, "Payment successful.", data);
  } catch (error) {
    console.log("Error verifying payment:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
