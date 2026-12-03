import * as timeEntryRepository from "../repository/timeEntryRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_CREATED, HTTP_BAD_REQUEST } from "../utils/constants.js";

export const getTimeEntries = async (req, res) => {
  const context = { req, res };
  try {
    const data = await timeEntryRepository.getTimeEntries(context);
    return response(
      context,
      HTTP_OK,
      "Time entries retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting time entries: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTimeEntryById = async (req, res) => {
  const context = { req, res };
  try {
    const data = await timeEntryRepository.getTimeEntryById(context);
    return response(
      context,
      HTTP_OK,
      "Time entry retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting time entry by id: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

