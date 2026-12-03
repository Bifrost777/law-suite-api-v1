import { HTTP_BAD_REQUEST, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import {
  validateGetRevenueReportQuery,
  validateGetClientActivityReportQuery,
} from "../models/reportModel.js";
import * as reportRepository from "../repository/reportRepository.js";

/**
 * GET /api/v1/reports/revenue
 * Retrieve comprehensive SaaS revenue analytics report
 */
export const getRevenueReport = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetRevenueReportQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await reportRepository.getRevenueReportRepo(context);
    return response(
      context,
      HTTP_OK,
      "Revenue report fetched successfully.",
      data,
    );
  } catch (error) {
    console.error("Error fetching revenue report:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/reports/client-activity
 * Retrieve comprehensive client activity report and summary metrics
 */
export const getClientActivityReport = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetClientActivityReportQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await reportRepository.getClientActivityReportRepo(context);
    return response(
      context,
      HTTP_OK,
      "Client activity report fetched successfully.",
      data,
    );
  } catch (error) {
    console.error("Error fetching client activity report:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

