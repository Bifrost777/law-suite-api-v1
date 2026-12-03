import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import { validateEditLicense, validateLicense } from "../models/licenseModel.js";
import * as licenseRepository from "../repository/licenseRepository.js";
import { validateParamsId } from "../models/generalModel.js";

/**
 * Create a plan
 */
export const createLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateLicense(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await licenseRepository.createLicense(context);
    return response(context, HTTP_CREATED, "Plan created successfully.", data);
  } catch (e) {
    console.log("Error creating plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To get a plans
 */
export const getLicenses = async (req, res) => {
  const context = { req, res };
  try {
    const data = await licenseRepository.getLicenses(context);
    return response(context, HTTP_OK, "Plans retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting plans:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To get plan
 */
export const getLicense = async (req, res) => {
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
    const data = await licenseRepository.getLicense(context);
    return response(context, HTTP_OK, "Plan retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To update a plan
 */
export const updateLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateEditLicense(context);
    const { error: errorParams } = validateParamsId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await licenseRepository.updateLicense(context);
    return response(context, HTTP_CREATED, "Plan updated successfully.", data);
  } catch (e) {
    console.log("Error updating plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To delete plan
 */
export const deleteLicense = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await licenseRepository.deleteLicense(context);
    return response(context, HTTP_CREATED, "Plan deleted successfully.", data);
  } catch (e) {
    console.log("Error deleting plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
