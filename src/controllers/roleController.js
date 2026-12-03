import { validateRole, validateUpdateRole, validateAssignPermissions } from "../models/roleModel.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import * as roleRepository from "../repository/roleRepository.js";
import { validateParamsId, validateParamsUuId } from "../models/generalModel.js";


// To create a role
export const createRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRole(context);
    if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`,);

    const data = await roleRepository.createRole(context);
    return response(context, HTTP_CREATED, "Role created successfully.", data);
  } catch (e) {
    console.log("Error creating role:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// To get a roles
export const getRoles = async (req, res) => {
  const context = { req, res };
  try {
    const data = await roleRepository.getRoles(context);
    return response(context, HTTP_OK, "Roles retrieved successfully.", data);
  } catch (error) {
    console.log("Error getting roles:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// To get a specific role
export const getRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`,);

    const data = await roleRepository.getSpecificRole(context);
    return response(context, HTTP_OK, "Role retrieved successfully.", data);
  } catch (error) {
    console.log("Error getting role:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * To update a role
 */
export const updateRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateRole(context);
    const { error: errorParams } = validateParamsId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(context, HTTP_BAD_REQUEST, `${validationError.details[0].message.replace(/\\|"/g, "")}`);
    }

    const data = await roleRepository.updateRole(context);
    return response(context, HTTP_OK, "Role updated successfully.", data);
  } catch (e) {
    console.log("Error updating role:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * To delete a role
 */
export const deleteRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsId(context);
    if (error) {
      return response(context, HTTP_BAD_REQUEST, `${validationError.details[0].message.replace(/\\|"/g, "")}`);
    }
    const data = await roleRepository.deleteRole(context);
    return response(context, HTTP_OK, "Role deleted successfully.", data);
  } catch (error) {
    console.log("Error deleting role:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getPlanPermissionsByOrganization = async (req, res) => {
  const context = { req, res };
  try {
    const data = await roleRepository.getPlanPermissionsByOrganization(context);
    return response(
      context,
      HTTP_OK,
      "Permissions retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error getting permissions:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
/**
 * Assign permissions to a role
 */
export const assignPermissions = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsId(context);
    const { error } = validateAssignPermissions(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await roleRepository.assignPermissions(context);
    return response(
      context,
      HTTP_OK,
      "Permissions assigned successfully.",
      data,
    );
  } catch (e) {
    console.log("Error assigning permissions:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * Get permissions for a role
 */
export const getRolePermissions = async (req, res) => {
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
    const data = await roleRepository.getRolePermissionsRepo(context);
    return response(
      context,
      HTTP_OK,
      "Role permissions retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error getting role permissions:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
