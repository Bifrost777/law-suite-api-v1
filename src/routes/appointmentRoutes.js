import { Router } from "express";
import {
  createAppointment,
  getAppointments,
  getAppointment,
  updateAppointment,
  deleteAppointment,
  rescheduleAppointment,
  decision,
  getLawyers,
  getLawyer,
  getLawyerDashboard,
  getClientDashboard,
  updateAppointmentStatus,
} from "../controllers/appointmentController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";

const router = Router();

// ===== APPOINTMENT DASHBOARD ENDPOINTS =====
router.get(
  "/dashboard/lawyer",
  authorizeUserPermissions("view-appointment"),
  getLawyerDashboard,
);
router.get(
  "/dashboard/client",
  authorizeUserPermissions("view-appointment"),
  getClientDashboard,
);

// ===== APPOINTMENT CRUD ENDPOINTS =====

// Create appointment request
router.post(
  "/",
  authorizeUserPermissions("create-appointment"),
  createAppointment,
);
// Get all appointments
router.get("/", authorizeUserPermissions("view-appointment"), getAppointments);

/**
 * APPOINTMENT STATUS ACTION ENDPOINTS
 */

// Process an appointment decision (approve or reject)
router.post(
  "/decision/:id",
  authorizeUserPermissions("decision-appointment"),
  decision,
);

// Reschedule appointment
router.post(
  "/reschedule/:id",
  authorizeUserPermissions("reschedule-appointment"),
  rescheduleAppointment,
);

router.post(
  "/status/:id",
  authorizeUserPermissions("update-appointment"),
  updateAppointmentStatus,
);

/**
 * LAWYER DIRECTORY ENDPOINTS
 */

// Get available lawyers
router.get(
  "/lawyers",
  authorizeUserPermissions("view-appointment"),
  getLawyers,
);

// View details for a specific lawyer
router.get(
  "/lawyers/:id",
  authorizeUserPermissions("view-appointment"),
  getLawyer,
);
// Get single appointment
router.get(
  "/:id",
  authorizeUserPermissions("view-appointment"),
  getAppointment,
);

// Update appointment
router.put(
  "/:id",
  authorizeUserPermissions("update-appointment"),
  updateAppointment,
);

// Delete appointment
router.delete(
  "/:id",
  authorizeUserPermissions("delete-appointment"),
  deleteAppointment,
);

export default router;
