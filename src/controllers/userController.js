import { errorResponse, response } from "../transformers/index.js";
import * as userRepository from "../repository/userRepository.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { validateEditUser, validateUser } from "../models/userModel.js";
import { validateParamsUuId } from "../models/generalModel.js";


/**
 * create a user
 */
export const createUser = async (req, res) => {
    const context = { req, res };
    try {
        const { error } = validateUser(context);
        if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`,);
        const data = await userRepository.createUser(context);
        return response(context, HTTP_CREATED, "User created successfully.", data);
    } catch (e) {
        console.log("Error create user", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return
    }
}

/**
 * To get a all users
 */
export const getUsers = async (req, res) => {
    const context = { req, res };
    try {
        const data = await userRepository.getUsers(context);
        return response(context, HTTP_OK, "Users retrieved successfully.", data);
    } catch (e) {
        console.log("Error getting users", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return
    }
}

/**
 * To get user
 */
export const getUser = async (req, res) => {
    const context = { req, res };
    try {
        const { error } = validateParamsUuId(context);
        if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`);
        const data = await userRepository.getUser(context);
        return response(context, HTTP_OK, "User retrieved successfully.", data);
    } catch (e) {
        console.log("Error getting user", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return
    }
}

/**
 * update a user
 */
export const updateUser = async (req, res) => {
    const context = { req, res };
    try {
        const { error } = validateEditUser(context);
        const { error: errorParams } = validateParamsUuId(context);
        if (error || errorParams) {
            const validationError = error || errorParams;
            return response(context, HTTP_BAD_REQUEST, `${validationError.details[0].message.replace(/\\|"/g, "")}`);
        }
        const data = await userRepository.updateUser(context);
        return response(context, HTTP_OK, "User update successfully.", data);
    } catch (e) {
        console.log("Error update user", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return
    }
}

/**
 * To delete user
 */
export const deleteUser = async (req, res) => {
    const context = { req, res };
    try {
        const { error } = validateParamsUuId(context);
        if (error) return response(context, HTTP_BAD_REQUEST, `${error.details[0].message.replace(/\\|"/g, "")}`);
        const data = await userRepository.deleteUser(context);
        return response(context, HTTP_OK, "User delete successfully.", data);
    } catch (e) {
        console.log("Error delete user", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return
    }
}

export const getUserPlans = async (req, res) => {
    const context = { req, res };
    try {
        const data = await userRepository.getUserPlans(context);
        return response(
            context,
            HTTP_OK,
            "User plans retrieved successfully.",
            data,
        );
    } catch (e) {
        console.log("Error getting user plans:", e.message);
        const isErrorResponse = errorResponse(e, context);
        if (isErrorResponse) return;
    }
};