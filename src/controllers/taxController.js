import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import { validateEditTax, validateTaxes } from "../models/taxModel.js";
import * as taxRepository from "../repository/taxRepository.js";
import { validateParamsUuId } from "../models/generalModel.js";


/**
 * Create a tax
 */
export const createTax = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateTaxes(context);
    if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`,);

    const data = await taxRepository.createTax(context);
    return response(context, HTTP_CREATED, "Tax created successfully.", data);
  } catch (e) {
    console.log("Error creating tax:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To get a taxes
 */
export const getTaxes = async (req, res) => {
  const context = { req, res };
  try {
    const data = await taxRepository.getTaxes(context);
    return response(context, HTTP_OK, "Taxes retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting texes:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To get tax
 */
export const getTax = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`);
    const data = await taxRepository.getTax(context);
    return response(context, HTTP_OK, "Tax retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting tax:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};


/**
 * To update a tax
 */
export const updateTax = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateEditTax(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(context, HTTP_BAD_REQUEST, `${validationError.details[0].message.replace(/\\|"/g, "")}`);
    }

    const data = await taxRepository.updateTax(context);
    return response(context, HTTP_OK, "Tax updated successfully.", data);
  } catch (e) {
    console.log("Error updating tax:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To delete tax
 */
export const deleteTax = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`);

    const data = await taxRepository.deleteTax(context);
    return response(context, HTTP_OK, "Tax deleted successfully.", data);
  } catch (e) {
    console.log(`Error deleting tax: ${e.message}`);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
