import {
  validateSuperAdmin,
  validateUpDateSuperAdmin,
} from "../models/superAdminModels.js";
import errorResponse from "../transformers/errorResponse.js";
import response from "../transformers/response.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import * as superAdminRepository from "../repository/superAdminRepository.js";
import { validateParamsUuId } from "../models/generalModel.js";

export const createSuperAdmin = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateSuperAdmin(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await superAdminRepository.createSuperAdminRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Super admin created successfully.",
      data,
    );
  } catch (error) {
    console.log("Error creating super admin:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSuperAdmins = async (req, res) => {
  const context = { req, res };
  try {
    const data = await superAdminRepository.getSuperAdminsRepo(context);
    return response(context, HTTP_OK, "Super admins retrieved successfully.", data);
  } catch (error) {
    console.log("error getting super admins:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getSuperAdmin = async (req, res) => {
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
    const data = await superAdminRepository.getSuperAdminRepo(context);
    return response(context, HTTP_OK, "Super admin retrieved successfully.", data);
  } catch (error) {
    console.log("error getting super admin:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const upDateSuperAdmin = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsUuId(context);
    const { error: errorBody } = validateUpDateSuperAdmin(context);
    if (errorParams || errorBody) {
      const validationError = errorParams || errorBody;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await superAdminRepository.updateSuperAdminRepo(context);
    return response(context, HTTP_OK, "Super admin updated successfully.", data);
  } catch (error) {
    console.log("error update super admin:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteSuperAdmin = async (req, res) => {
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
    const data = await superAdminRepository.deleteSuperAdminRepo(context);
    return response(context, HTTP_OK, "Super admin deleted successfully.", data);
  } catch (error) {
    console.log("error deleting super admin:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
