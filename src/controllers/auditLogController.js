import {
  validateGetAccessHistory,
  validateGetFirmAuditLogs,
  validateGetPlatformAuditLogs,
  validateGetEmployeeAuditLogs,
} from "../models/auditLogModel.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_OK } from "../utils/constants.js";
import * as auditLogRepository from "../repository/auditLogRepository.js";

// 1. Employee Access & Audit Logs (Merged /employees and /employees/:employee_id)
export const getEmployeeAuditLogs = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateGetEmployeeAuditLogs(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await auditLogRepository.getEmployeeAuditLogs(context);
    return res.status(HTTP_OK).json(data);
  } catch (error) {
    console.log("Error getting employee audit logs:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getEmployeeAuditLogsById = getEmployeeAuditLogs;

// 2. Session Timeout & Activity Logout Logs
export const getAccessHistory = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateGetAccessHistory(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await auditLogRepository.getAccessHistory(context);
    return res.status(HTTP_OK).json(data);
  } catch (error) {
    console.log("Error getting access history:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// 3. Platform Activity Logs (Super Admin Only)
export const getPlatformAuditLogs = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateGetPlatformAuditLogs(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await auditLogRepository.getPlatformAuditLogs(context);
    return res.status(HTTP_OK).json(data);
  } catch (error) {
    console.log("Error getting platform audit logs:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// 4. Firm-level Activity Logs (Firm Admin)
export const getFirmAuditLogs = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateGetFirmAuditLogs(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await auditLogRepository.getFirmAuditLogs(context);
    return res.status(HTTP_OK).json(data);
  } catch (error) {
    console.log("Error getting firm audit logs:", error.message || error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
