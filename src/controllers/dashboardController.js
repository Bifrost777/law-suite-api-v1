import { validateDashboardQuery } from "../models/dashboardModel.js";
import { getDashboardService } from "../services/dashboardService.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_OK } from "../utils/constants.js";

/**
 * GET /api/dashboard
 * Retrieve role-based dashboard overview for authenticated user.
 */
export const getDashboard = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateDashboardQuery(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const data = await getDashboardService(context);
    return response(
      context,
      HTTP_OK,
      "Dashboard metrics retrieved successfully.",
      data
    );
  } catch (error) {
    console.error("Error fetching dashboard data:", error.message || error);
    const isErrorHandled = errorResponse(error, context);
    if (isErrorHandled) return;
  }
};
