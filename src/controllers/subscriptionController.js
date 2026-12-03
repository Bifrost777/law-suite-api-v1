import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import * as subscriptionRepository from "../repository/subscriptionRepository.js";
import {
  validateMakeOrder,
  validateMakePayment,
  validateAssignLicense,
  validateReleaseLicense,
  validateRenewOrder,
  validateRenewPayment,
  validateAdminPayment,
  validateAdminRenewOrder,
  validateAdminRenewPayment,
  validateGetSubscriptionUsersQuery,
} from "../models/subscriptionModel.js";
import { validateParamsId } from "../models/generalModel.js";

export const makeOrder = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateMakeOrder(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.makeOrder(context);
    return response(context, HTTP_CREATED, "Order created successfully.", data);
  } catch (error) {
    console.log("Error creating order:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const makePayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateMakePayment(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.makePayment(context);
    return response(context, HTTP_OK, "Payment processed.", data);
  } catch (error) {
    console.log("Error processing payment:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const cancelSubscription = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.cancelSubscription(context);
    return response(
      context,
      HTTP_OK,
      "Subscription cancelled successfully.",
      data,
    );
  } catch (error) {
    console.log("Error cancelling subscription:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSubscriptions = async (req, res) => {
  const context = { req, res };
  try {
    const data = await subscriptionRepository.getSubscriptionsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Subscriptions retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error fetching subscriptions:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSubscription = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await subscriptionRepository.getSubscription(context);
    return response(
      context,
      HTTP_OK,
      "Users retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error fetching subscription:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const assignLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateAssignLicense(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.assignLicenseRepo(context);
    return response(context, HTTP_OK, "License assigned successfully.", data);
  } catch (error) {
    console.log("Error assigning license:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const releaseLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateReleaseLicense(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.releaseLicenseRepo(context);
    return response(context, HTTP_OK, "License released successfully.", data);
  } catch (error) {
    console.log("Error releasing license:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const renewOrder = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRenewOrder(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.renewOrderRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Renewal order created successfully.",
      data,
    );
  } catch (error) {
    console.log("Error creating renewal order:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const renewPayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRenewPayment(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.renewPaymentRepo(context);
    return response(
      context,
      HTTP_OK,
      "Renewal payment processed successfully.",
      data,
    );
  } catch (error) {
    console.log("Error processing renewal payment:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const adminMakePayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateAdminPayment(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.adminMakePaymentRepo(context);
    return response(
      context,
      HTTP_OK,
      "Onboarding payment completed and account activated successfully.",
      data,
    );
  } catch (error) {
    console.log("Error processing admin onboarding payment:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const adminRenewOrder = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateAdminRenewOrder(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.adminRenewOrderRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Renewal order created by admin successfully.",
      data,
    );
  } catch (error) {
    console.log("Error creating admin renewal order:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const adminRenewPayment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateAdminRenewPayment(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.adminRenewPaymentRepo(context);
    return response(
      context,
      HTTP_OK,
      "Renewal payment processed and account reactivated by admin successfully.",
      data,
    );
  } catch (error) {
    console.log("Error processing admin renewal payment:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getUnassignedUsers = async (req, res) => {
  const context = { req, res };
  try {
    const data = await subscriptionRepository.getUnassignedUsersRepo(context);
    return response(
      context,
      HTTP_OK,
      "Unassigned users retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error fetching unassigned users:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSubscriptionById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const data = await subscriptionRepository.getSubscriptionById(context);
    return response(
      context,
      HTTP_OK,
      "Subscription retrieved successfully.",
      data
    );
  } catch (error) {
    console.log("Error retrieving subscription by ID:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSubscriptionUsers = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetSubscriptionUsersQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await subscriptionRepository.getSubscriptionUsersRepo(context);
    return response(
      context,
      HTTP_OK,
      "Users retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error fetching subscription users:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};


