import { validatePlan, validateUpdatePlan } from "../models/planModel.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED } from "../utils/constants.js";
import * as planRepository from "../repository/planRepository.js";
import { validateParamsId } from "../models/generalModel.js";

/**
 * Create a Plan
 */
export const addPlan = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePlan(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await planRepository.addPlanRepo(context);
    return response(context, HTTP_CREATED, "Plan added successfully.", data);
  } catch (e) {
    console.log("Error adding Plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
/**
 *
 * get all
 */
export const getPlans = async (req, res) => {
  const context = { req, res };
  try {
    const data = await planRepository.getPlansRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Plans retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error getting Plans:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
/**
 * get plan by plan
 */

export const getPlan = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);

    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await planRepository.getPlanRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Plan retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error getting Plan by id:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 *  To update a plan
 * body can include:
 *  { name, description, status,monthlyCost,yearlyCost,
 *    permission_ids: [int]
 *  }
 */

export const updatePlan = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateUpdatePlan(context);
    const { error: errorParams } = validateParamsId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await planRepository.updatePlanRepo(context);
    return response(context, HTTP_CREATED, "Plan updated successfully.", data);
  } catch (e) {
    console.log("Error updating Plan:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * delete by id
 */

export const deletePlan = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    console.log("test 123");
    const data = await planRepository.deletePlanRepo(context);
    return response(context, HTTP_CREATED, "Plan deleted successfully.", data);
  } catch (error) {
    console.log("Error deleting Plan:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
