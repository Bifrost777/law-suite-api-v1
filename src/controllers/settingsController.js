import {
  validateCompanySettings,
  validateStorageUpdate,
  validateUpdateAllowedExtensions,
} from "../models/settingsModel.js";
import errorResponse from "../transformers/errorResponse.js";
import response from "../transformers/response.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CREATED,
  HTTP_OK,
  HTTP_NOT_FOUND,
} from "../utils/constants.js";
import * as settingsRepository from "../repository/settingsRepository.js";

/**
 * Company / Organization Settings Controllers
 */
export const getCompanySettings = async (req, res) => {
  const context = { req, res };
  try {
    const data = await settingsRepository.getCompanySettingsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Company settings retrieved successfully.",
      data
    );
  } catch (error) {
    console.log("Error fetching company settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateCompanySettings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCompanySettings(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }
    const data = await settingsRepository.updateCompanySettingsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Company settings updated successfully.",
      data
    );
  } catch (error) {
    console.log("Error updating company settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Storage configuration controllers
 */
export const getStorageConfig = async (req, res) => {
  const context = { req, res };
  try {
    const data = await settingsRepository.getStorageConfigRepo(context);
    return response(
      context,
      HTTP_OK,
      "Storage configuration retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting storage config: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateStorageConfig = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateStorageUpdate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await settingsRepository.updateStorageConfigRepo(context);
    return response(
      context,
      HTTP_OK,
      "Storage configuration updated successfully",
      data,
    );
  } catch (error) {
    console.log(`Error updating storage config: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Allowed File Extensions controllers
 */
export const getAllowedFileExtensions = async (req, res) => {
  const context = { req, res };
  try {
    const data = await settingsRepository.getAllowedFileExtensionsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Allowed file extensions retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting allowed file extensions: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateAllowedFileExtensions = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateAllowedExtensions(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await settingsRepository.updateAllowedFileExtensionsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Allowed file extensions updated successfully",
      data,
    );
  } catch (error) {
    console.log(`Error updating allowed file extensions: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

