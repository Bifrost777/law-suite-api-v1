import {
  validateCreateAppointment,
  validateUpdateAppointment,
  validateRescheduleAppointment,
  validateDecision,
  validateUpdateAppointmentStatus,
} from "../models/appointmentModel.js";
import { validateParamsUuId } from "../models/generalModel.js";

import * as appointmentRepository from "../repository/appointmentRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_CREATED, HTTP_BAD_REQUEST } from "../utils/constants.js";

// ===== APPOINTMENT CRUD CONTROLLERS =====

/**
 * Create appointment request
 */
export const createAppointment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateAppointment(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await appointmentRepository.createAppointment(context);
    return response(
      context,
      HTTP_CREATED,
      "Appointment request created successfully",
      data,
    );
  } catch (error) {
    console.log(`Error creating appointment: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Get all appointments with filters
 */
export const getAppointments = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.getAppointments(context);
    return response(
      context,
      HTTP_OK,
      "Appointments retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting appointments: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Get single appointment
 */
export const getAppointment = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.getAppointment(context);
    return response(
      context,
      HTTP_OK,
      "Appointment retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting appointment: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Update appointment
 */
export const updateAppointment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateAppointment(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await appointmentRepository.updateAppointment(context);
    return response(context, HTTP_OK, "Appointment updated successfully", data);
  } catch (error) {
    console.log(`Error updating appointment: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Delete appointment
 */
export const deleteAppointment = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.deleteAppointment(context);
    return response(context, HTTP_OK, "Appointment deleted successfully", data);
  } catch (error) {
    console.log(`Error deleting appointment: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// ===== APPOINTMENT STATUS ACTION CONTROLLERS =====
/**
 *Process an appointment decision (approve or reject)
 */
export const decision = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateDecision(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await appointmentRepository.decision(context);
    const isAccept = ["confirmed", "approved"].includes(data.status);
    const message = isAccept
      ? "Appointment accepted successfully"
      : "Appointment rejected successfully";
    return response(context, HTTP_OK, message, data);
  } catch (error) {
    console.log(`Error processing appointment decision: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Reschedule appointment
 */
export const rescheduleAppointment = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRescheduleAppointment(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await appointmentRepository.rescheduleAppointment(context);
    return response(
      context,
      HTTP_OK,
      "Appointment rescheduled successfully",
      data,
    );
  } catch (error) {
    console.log(`Error rescheduling appointment: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateAppointmentStatus = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateAppointmentStatus(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }

    const data = await appointmentRepository.updateAppointmentStatus(context);
    return response(
      context,
      HTTP_OK,
      "Appointment status updated successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error updating appointment status: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};



/**
 * Get available lawyers
 */
export const getLawyers = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.getLawyers(context);
    return response(context, HTTP_OK, "Lawyers retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting lawyers: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
// ===== LAWYER DIRECTORY CONTROLLERS =====

/**
 * Get single lawyer
 */
export const getLawyer = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await appointmentRepository.getLawyer(context);
    return response(context, HTTP_OK, "Lawyer retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting lawyer by id: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Get lawyer appointment dashboard
 */
export const getLawyerDashboard = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.getLawyerDashboard(context);
    return response(
      context,
      HTTP_OK,
      "Lawyer appointment dashboard retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting lawyer appointment dashboard: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Get client appointment dashboard
 */
export const getClientDashboard = async (req, res) => {
  const context = { req, res };
  try {
    const data = await appointmentRepository.getClientDashboard(context);
    return response(
      context,
      HTTP_OK,
      "Client appointment dashboard retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting client appointment dashboard: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
