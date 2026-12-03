import { validateStorageUpdate } from "../models/storageModel.js";
import * as storageRepository from "../repository/storageRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_OK } from "../utils/constants.js";

export const getStorageConfig = async (req, res) => {
  const context = { req, res };
  try {
    const data = await storageRepository.getStorageConfigRepo(context);
    return response(context, HTTP_OK, "Storage configuration retrieved successfully", data);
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

    const data = await storageRepository.updateStorageConfigRepo(context);
    return response(context, HTTP_OK, "Storage configuration updated successfully", data);
  } catch (error) {
    console.log(`Error updating storage config: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};