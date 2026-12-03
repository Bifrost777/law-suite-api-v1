import { errorResponse, response } from "../transformers/index.js";
import {
  createUserModel,
  updateUserModel,
  updatePasswordModel,
  userIdParamSchema,
  listUserSchema,
  assignRoleSchema,
  updateUserStatusSchema,
} from "../models/userManagementModel.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CREATED,
  HTTP_OK,
} from "../utils/constants.js";
import * as userManagementRepository from "../repository/userManagementRepository.js";

// =========================================================
// GET USER PLANS (preserved)
// =========================================================
// export const getUserPlans = async (req, res) => {
//   const context = { req, res };
//   try {
//     const data = await userManagementRepository.getUserPlans(context);
//     return response(
//       context,
//       HTTP_OK,
//       "User plans retrieved successfully.",
//       data,
//     );
//   } catch (e) {
//     console.log("Error getting user plans:", e.message);
//     const isErrorResponse = errorResponse(e, context);
//     if (isErrorResponse) return;
//   }
// };

// =========================================================
// CREATE USER
// =========================================================
export const createUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = createUserModel(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.createUser(context);
    return response(
      context,
      HTTP_CREATED,
      "User created successfully.",
      data,
    );
  } catch (e) {
    console.log("Error creating user:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// ASSIGN ROLE (preserved)
// =========================================================
export const assignRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramErr } = userIdParamSchema.validate(req.params);
    const { error: bodyErr } = assignRoleSchema.validate(req.body, {
      abortEarly: false,
    });
    if (paramErr || bodyErr) {
      const err = paramErr || bodyErr;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.assignRole(context);
    return response(context, HTTP_OK, "Role assigned successfully", data);
  } catch (e) {
    console.log("Error assigning role:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// LIST USERS
// =========================================================
export const listUsers = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = listUserSchema.validate(req.query);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.listUsers(context);
    return response(context, HTTP_OK, "Users retrieved successfully.", data);
  } catch (e) {
    console.log("Error listing users:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// GET USER
// =========================================================
export const getUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = userIdParamSchema.validate(req.params);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.getUser(context);
    return response(context, HTTP_OK, "User retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting user:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// UPDATE USER
// =========================================================
export const updateUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramErr } = userIdParamSchema.validate(req.params);
    const { error: bodyErr } = updateUserModel(context);
    if (paramErr || bodyErr) {
      const err = paramErr || bodyErr;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.updateUser(context);
    return response(context, HTTP_OK, "User updated successfully.", data);
  } catch (e) {
    console.log("Error updating user:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// DELETE USER
// =========================================================
export const deleteUser = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = userIdParamSchema.validate(req.params);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.deleteUser(context);
    return response(context, HTTP_OK, "User deleted successfully.", data);
  } catch (e) {
    console.log("Error deleting user:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// REMOVE ROLE (preserved)
// =========================================================
export const removeRole = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramErr } = userIdParamSchema.validate(req.params);
    const { error: bodyErr } = assignRoleSchema.validate(req.body, {
      abortEarly: false,
    });
    if (paramErr || bodyErr) {
      const err = paramErr || bodyErr;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.removeRole(context);
    return response(context, HTTP_OK, "Role removed successfully", data);
  } catch (e) {
    console.log("Error removing role:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// UPDATE USER STATUS (preserved)
// =========================================================
export const updateUserStatus = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramErr } = userIdParamSchema.validate(req.params);
    const { error: bodyErr } = updateUserStatusSchema.validate(req.body, {
      abortEarly: false,
    });
    if (paramErr || bodyErr) {
      const err = paramErr || bodyErr;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await userManagementRepository.updateUserStatus(context);
    return response(context, HTTP_OK, "User status updated successfully", data);
  } catch (error) {
    console.log("Error updating user status:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// =========================================================
// UPDATE PASSWORD
// =========================================================
export const updatePassword = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramErr } = userIdParamSchema.validate(req.params);
    const { error: bodyErr } = updatePasswordModel(context);
    if (paramErr || bodyErr) {
      const err = paramErr || bodyErr;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${err.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await userManagementRepository.updatePassword(context);
    return response(context, HTTP_OK, "Password updated successfully.", data);
  } catch (e) {
    console.log("Error updating password:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
