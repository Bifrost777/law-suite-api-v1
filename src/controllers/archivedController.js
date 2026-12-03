import { validateParamsUuId } from "../models/generalModel.js";
import * as archivedRepository from "../repository/archivedRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_CREATED, HTTP_BAD_REQUEST } from "../utils/constants.js";

export const getAllArchived = async (req, res) => {
  const context = { req, res };
  try {
    const data = await archivedRepository.getAllArchived(context);
    return response(
      context,
      HTTP_OK,
      "Archived documents retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting archived documents : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getArchived = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await archivedRepository.getArchived(context);
    return response(
      context,
      HTTP_OK,
      "archived document retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting archived document : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteArchived = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await archivedRepository.deleteArchived(context);
    return response(context, HTTP_OK, "Document permanently deleted", data);
  } catch (error) {
    console.log(`Error deleting  archived document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const restoreArchived = async (req, res) => {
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
    const data = await archivedRepository.restoreArchived(context);
    return response(context, HTTP_OK, "Item restored successfully", data);
  } catch (error) {
    console.log(`Error restoring from Archived: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
