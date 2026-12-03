
import * as calendarRepository from "../repository/calendarRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_BAD_REQUEST } from "../utils/constants.js";

export const getCalendar = async (req, res) => {
  const context = { req, res };
  try {
    const data = await calendarRepository.getCalendar(context);
    return response(context, HTTP_OK, "Calendar events retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting calendar: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
