import {
  validateProductivityQuery,
  validateUserParamsId,
} from "../models/productivityModel.js";
import {
  getProductivityMetricsRepo,
  getUserProductivityRepo,
} from "../repository/productivityRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_BAD_REQUEST } from "../utils/constants.js";

export const getProductivityMetrics = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateProductivityQuery(context);
    if (error) {
      return response(context, HTTP_BAD_REQUEST, error.details[0].message);
    }

    const data = await getProductivityMetricsRepo(context);
    return response(context, HTTP_OK, "Productivity metrics retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting productivity metrics: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getUserProductivity = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramError } = validateUserParamsId(context);
    if (paramError) {
      return response(context, HTTP_BAD_REQUEST, paramError.details[0].message);
    }

    const { error } = validateProductivityQuery(context);
    if (error) {
      return response(context, HTTP_BAD_REQUEST, error.details[0].message);
    }

    const data = await getUserProductivityRepo(context);
    return response(context, HTTP_OK, "User productivity retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting user productivity: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
