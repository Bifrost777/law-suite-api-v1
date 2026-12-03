import { validateCreatePermission, listPermissionSchema } from "../models/permissionModel.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import * as permissionRepository from "../repository/permissionRepository.js";

/**
 * Create a new permission (super admin only)
 */
export const createPermission = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreatePermission(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await permissionRepository.createPermissionRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Permission created successfully.",
      data,
    );
  } catch (e) {
    console.log("Error creating permission:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/**
 * List all permissions
 */
export const getPermissions = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = listPermissionSchema.validate(req.query);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await permissionRepository.getPermissionsRepo(context);
    return response(context, HTTP_OK, "Permissions retrieved successfully.", data);
  } catch (error) {
    console.log("Error getting permissions:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
