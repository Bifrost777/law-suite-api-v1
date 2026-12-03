import prisma from "../config/prismaClient.js";

// ===== HELPER FUNCTIONS =====

/**
 * Check if appointment time conflicts with existing appointments
 * @param {String} lawyerId - Lawyer's UUID
 * @param {Date} startTime - Appointment start time
 * @param {Date} endTime - Appointment end time
 * @param {String} excludeAppointmentId - Optional: appointment ID to exclude from check
 * @returns {Promise<Boolean>} - true if conflict exists
 */
export const checkTimeConflict = async (lawyerId, startTime, endTime, excludeAppointmentId = null) => {
  try {
    const where = {
      lawyerId,
      status: {
        in: ["pending", "approved", "rescheduled"],
      },
      appointmentDate: {
        lt: endTime,
      },
      deletedAt: null,
    };

    // Add condition to exclude specific appointment
    if (excludeAppointmentId) {
      where.id = { not: excludeAppointmentId };
    }

    const conflict = await prisma.appointmentRequest.findFirst({
      where,
    });

    if (conflict) {
      const conflictEnd = new Date(conflict.appointmentDate.getTime() + conflict.duration * 60000);
      // Check if times overlap
      if (startTime < conflictEnd && endTime > conflict.appointmentDate) {
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error("Error checking time conflict:", error);
    throw error;
  }
};