import {
  validateCreateClient,
  validateUpdateClient,
  validateUpdateClientStatus,
  validateGetClients,
  validateParamsUuId,
} from "../models/clientModel.js";
import * as clientRepository from "../repository/clientRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CREATED,
  HTTP_OK,
  HTTP_NOT_FOUND,
} from "../utils/constants.js";

export const createClient = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateClient(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.createClientRepo(context);
    return response(context, HTTP_CREATED, "Client created successfully", data);
  } catch (error) {
    console.log(`Error creating client: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getClients = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetClients(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.getClientsRepo(context);
    return response(context, HTTP_OK, "Clients retrieved successfully", data);
  } catch (error) {
    console.log(`Error fetching clients: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getClient = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.getClientRepo(context);
    return response(context, HTTP_OK, "Client retrieved successfully", data);
  } catch (error) {
    console.log(`Error fetching client: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateClient = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateClient(context);
    const { error: paramsError } = validateParamsUuId(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.updateClientRepo(context);
    return response(context, HTTP_OK, "Client updated successfully", data);
  } catch (error) {
    console.log(`Error updating client: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateClientStatus = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateClientStatus(context);
    const { error: paramsError } = validateParamsUuId(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.updateClientStatusRepo(context);
    return response(context, HTTP_OK, "Client status updated successfully", data);
  } catch (error) {
    console.log(`Error updating client status: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteClient = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.deleteClientRepo(context);
    return response(context, HTTP_OK, "Client deleted successfully", data);
  } catch (error) {
    console.log(`Error deleting client: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const hardDeleteClient = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const data = await clientRepository.hardDeleteClientRepo(context);
    return response(context, HTTP_OK, "Client permanently deleted", data);
  } catch (error) {
    console.log(`Error hard deleting client: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};