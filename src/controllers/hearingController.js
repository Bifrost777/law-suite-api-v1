import * as hearingRepository from "../repository/hearingRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_BAD_REQUEST } from "../utils/constants.js";
import { validateParamsUuId } from "../models/generalModel.js";

export const getGlobalHearings = async (req, res) => {
  const context = { req, res };
  try {
    const data = await hearingRepository.getGlobalHearingsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Hearings retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting global hearings:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

export const getGlobalHearingById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await hearingRepository.getGlobalHearingByIdRepo(context);
    return response(
      context,
      HTTP_OK,
      "Hearing retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting global hearing:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
