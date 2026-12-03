import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import {
  validateGetTenants,
  validateInitiateRegistration,
  validateRegisterTenant,
  validateResendRegistrationOtp,
  validateUpdateTenant,
  validateUpdateUser,
  validateUserStatus,
  validateCreateTenantByAdmin,
  validateUpdateOrganizationDetails,
} from "../models/tenantModel.js";
import { validateParamsUuId } from "../models/generalModel.js";

import * as tenantRepository from "../repository/tenantRepository.js";

export const initiateRegistration = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInitiateRegistration(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.initiateRegistrationRepo(context);
    return response(context, HTTP_OK, "OTP has been sent to your email.", data);
  } catch (e) {
    console.log("Error while initiating tenant registration:", e);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
export const resendRegistrationOtp = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateResendRegistrationOtp(context);

    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }

    const data = await tenantRepository.resendRegistrationOtpRepo(context);

    return response(
      context,
      HTTP_OK,
      "OTP has been resent to your email.",
      data,
    );
  } catch (e) {
    console.log("Error while resending registration OTP:", e);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

export const registerTenant = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRegisterTenant(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.registerTenantRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Tenant registered successfully.",
      data,
    );
  } catch (error) {
    console.log("Error registering tenant:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTenants = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetTenants(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await tenantRepository.getTenantsRepo(context);
    return response(context, HTTP_OK, "Tenants retrieved successfully", data);
  } catch (error) {
    console.log("Error retrieving tenants:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTenant = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.getTenant(context);
    return response(context, HTTP_OK, "Tenant retrieved successfully.", data);
  } catch (error) {
    console.log("Error retrieving tenant:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateTenant = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorBody } = validateUpdateTenant(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (errorBody || errorParams) {
      const validationError = errorBody || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.updateTenantRepo(context);
    return response(context, HTTP_OK, "Tenant updated successfully.", data);
  } catch (error) {
    console.log("Error updating tenant:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteTenant = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.deleteTenantRepo(context);
    return response(context, HTTP_OK, "Tenant deleted successfully.", data);
  } catch (error) {
    console.log("Error deleting tenant:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorBody } = validateUpdateUser(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (errorBody || errorParams) {
      const validationError = errorBody || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.updateUserRepo(context);
    return response(context, HTTP_OK, "User updated successfully.", data);
  } catch (error) {
    console.log("Error updating user:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.deleteUserRepo(context);
    return response(context, HTTP_OK, "User deleted successfully.", data);
  } catch (error) {
    console.log("Error deleting user:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateUserStatus = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsUuId(context);
    const { error } = validateUserStatus(context);
    if (error || errorParams) {
      const err = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await tenantRepository.updateUserStatusRepo(context);
    return response(context, HTTP_OK, "Status updated successfully.", data);
  } catch (error) {
    console.log("Error updating status", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const createTenantByAdmin = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateTenantByAdmin(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await tenantRepository.createTenantByAdminRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Tenant and order created successfully.",
      data,
    );
  } catch (error) {
    console.log("Error creating tenant by admin:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const addOrganizationLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { validateAddOrganizationLicense } = await import(
      "../models/subscriptionModel.js"
    );
    const { error } = validateAddOrganizationLicense(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const { addOrganizationLicenseRepo } = await import(
      "../repository/subscriptionRepository.js"
    );
    const data = await addOrganizationLicenseRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Subscription assigned successfully.",
      data,
    );
  } catch (error) {
    console.log("Error adding organization license:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateOrganizationDetails = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateOrganizationDetails(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await tenantRepository.updateOrganizationDetailsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Organization details updated successfully.",
      data,
    );
  } catch (error) {
    console.log("Error updating organization details:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

