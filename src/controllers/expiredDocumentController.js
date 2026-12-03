

import { validateParamsUuId } from "../models/generalModel.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_OK } from "../utils/constants.js";
import * as expiredDocumentRepository from "../repository/expiredDocumentRepository.js";



export const getAllExpired = async (req, res) => {
  const context = { req, res };
  try {
    const data =
      await expiredDocumentRepository.getAllExpiredDocuments(context);
    return response(
      context,
      HTTP_OK,
      "expired documents retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting expired documents : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getExpired = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await expiredDocumentRepository.getExpiredDocument(context);
    return response(
      context,
      HTTP_OK,
      "expired document retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting expired document : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const restoreExpiredDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data =
      await expiredDocumentRepository.restoreExpiredDocument(context);

    return response(
      context,
      HTTP_CREATED,
      "Document restored successfully",
      data,
    );
  } catch (error) {
    console.log(`Error restore Document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteExpiredDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await expiredDocumentRepository.deleteExpiredDocument(context);

    return response(context, HTTP_OK, "Document deleted permanently", data);
  } catch (error) {
    console.log(`Error delete Document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
