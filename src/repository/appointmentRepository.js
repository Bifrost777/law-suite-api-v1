import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";


// ===== APPOINTMENT CRUD OPERATIONS =====

/**
 * Create a new appointment request
 */
export const createAppointment = async (context) => {
  const { req } = context;
  const {
    lawyer_id,
    appointment_date,
    start_time,
    end_time,
    duration = 60,
    type = "consultation",
    subject,
    description,
    meeting_type = "in_person",
    meeting_link,
    location,
    reminder_at,
    case_id,
  } = req.body;
  try {
    const clientId = getUserId(req.headers);
    const organizationId = getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization specific resources.",
      };
    }

    // Validate lawyer exists and belongs to same organization
    const lawyer = await prisma.user.findFirst({
      where: {
        id: lawyer_id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!lawyer) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Lawyer not found or does not belong to this organization.",
      };
    }

    // Validate client exists
    const client = await prisma.user.findFirst({
      where: {
        id: clientId,
        organizationId,
        isClient: true,
        deletedAt: null,
      },
    });

    if (!client) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Client not found.",
      };
    }

    // Validate case if provided
    if (case_id) {
      const caseExists = await prisma.case.findFirst({
        where: {
          id: case_id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!caseExists) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "Case not found.",
        };
      }
    }

    // Convert to dates
    const appointmentStart = start_time
      ? new Date(start_time)
      : new Date(appointment_date);
    const appointmentEnd = end_time
      ? new Date(end_time)
      : new Date(appointmentStart.getTime() + duration * 60000);

    // Create appointment request (pending lawyer approval)
    const appointment = await prisma.appointmentRequest.create({
      data: {
        appointmentDate: new Date(appointment_date),
        startTime: start_time ? new Date(start_time) : null,
        endTime: end_time ? new Date(end_time) : null,
        duration,
        type,
        status: "pending",
        subject: subject || null,
        description: description || null,
        meetingType: meeting_type || "in_person",
        meetingLink: meeting_link || null,
        location: location || null,
        reminderAt: reminder_at ? new Date(reminder_at) : null,
        clientId,
        lawyerId: lawyer_id,
        caseId: case_id || null,
        organizationId,
        createdById: clientId,
      },
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        lawyer: {
          select: {
            id: true,
            fullName: true,
            specialization: true,
            email: true,
          },
        },
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
      },
    });

    // Create audit log
    await createAuditLog(context, {
      organizationId,
      userId: clientId,
      action: AUDIT_ACTIONS.APPOINTMENT_CREATE,
      resourceType: "appointment",
      resourceId: appointment.id,
      metadata: {
        lawyerId: lawyer_id,
        appointmentDate: appointmentStart,
        duration,
        type,
      },
    });

    return {
      id: appointment.id,
      appointment_date: appointment.appointmentDate,
      start_time: appointment.startTime,
      end_time: appointment.endTime,
      duration: appointment.duration,
      type: appointment.type,
      status: appointment.status,
      subject: appointment.subject,
      description: appointment.description,
      meeting_type: appointment.meetingType,
      meeting_link: appointment.meetingLink,
      location: appointment.location,
      reminder_at: appointment.reminderAt,
      client_id: appointment.clientId,
      client_name: appointment.client?.fullName,
      client_email: appointment.client?.email,
      lawyer_id: appointment.lawyerId,
      lawyer_name: appointment.lawyer?.fullName,
      lawyer_specialization: appointment.lawyer?.specialization,
      case_id: appointment.caseId,
      case_number: appointment.case?.caseNumber,
      created_at: appointment.createdAt,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("createAppointmentRepo error:", error);
    throw error;
  }
};

/**
 * Get all appointments with filters and pagination
 */
export const getAppointments = async (context) => {
  const { req } = context;
  const {
    page = 1,
    size = 10,
    sort,
    status,
    lawyer_id,
    client_id,
    case_id,
    start_date,
    end_date,
    search,
  } = req.query;

  try {
    const organizationId = getOrganizationId(req.headers);
    const currentUserId = getUserId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const pageNum = parseInt(page) || 1;
    const pageSize = parseInt(size) || 10;
    const skip = (pageNum - 1) * pageSize;

    const sortFieldMap = {
      created_at: "createdAt",
      appointment_date: "appointmentDate",
      updated_at: "updatedAt",
      status: "status",
      duration: "duration",
      type: "type",
    };

    let orderBy = { appointmentDate: "desc" };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (prismaField) {
        orderBy = { [prismaField]: order };
      }
    }

    const where = {
      organizationId,
      deletedAt: null,
    };

    if (status) where.status = status;
    if (lawyer_id) where.lawyerId = lawyer_id;
    if (client_id) where.clientId = client_id;
    if (case_id) where.caseId = case_id;
    if (start_date || end_date) {
      where.appointmentDate = {};
      if (start_date) {
        where.appointmentDate.gte = new Date(start_date);
      }
      if (end_date) {
        where.appointmentDate.lte = new Date(end_date);
      }
    }
    // Apply search filter
    if (search?.trim()) {
      const searchTerm = search.trim();
      where.OR = [
        {
          client: {
            fullName: {
              contains: searchTerm,
              mode: "insensitive",
            },
          },
        },
        {
          lawyer: {
            fullName: {
              contains: searchTerm,
              mode: "insensitive",
            },
          },
        },
        {
          description: {
            contains: searchTerm,
            mode: "insensitive",
          },
        },
      ];
    }

    const [appointments, total] = await Promise.all([
      prisma.appointmentRequest.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include: {
          client: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          lawyer: {
            select: {
              id: true,
              fullName: true,
              specialization: true,
              email: true,
            },
          },
          case: {
            select: {
              id: true,
              caseNumber: true,
              title: true,
            },
          },
        },
      }),
      prisma.appointmentRequest.count({ where }),
    ]);
    const columns = {
      id: "ID",
      appointment_date: "APPOINTMENT DATE",
      start_time: "START TIME",
      end_time: "END TIME",
      duration: "DURATION",
      type: "TYPE",
      status: "STATUS",
      subject: "SUBJECT",
      description: "DESCRIPTION",
      meeting_type: "MEETING TYPE",
      meeting_link: "MEETING LINK",
      location: "LOCATION",
      response_note: "RESPONSE NOTE",
      responded_at: "RESPONDED AT",
      client_id: "CLIENT ID",
      client_name: "CLIENT NAME",
      lawyer_id: "LAWYER ID",
      lawyer_name: "LAWYER NAME",
      lawyer_specialization: "LAWYER SPECIALIZATION",
      case_id: "CASE ID",
      case_title: "CASE TITLE",
      case_number: "CASE NUMBER",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "appointment",
      metadata: { page: pageNum, size: pageSize, total },
    });

    return {
      pagination: {
        page: pageNum,
        size: pageSize,
        total,
        pageCount: Math.ceil(total / pageSize),
      },
      data: appointments.map((apt) => ({
        id: apt.id,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        status: apt.status,
        subject: apt.subject,
        description: apt.description,
        meeting_type: apt.meetingType,
        meeting_link: apt.meetingLink,
        location: apt.location,
        response_note: apt.responseNote,
        responded_at: apt.respondedAt,
        client_id: apt.clientId,
        client_name: apt.client?.fullName,
        lawyer_id: apt.lawyerId,
        lawyer_name: apt.lawyer?.fullName,
        lawyer_specialization: apt.lawyer?.specialization,
        case_id: apt.caseId,
        case_title: apt.case?.title ?? null,
        case_number: apt.case?.caseNumber,
        created_at: apt.createdAt,
        updated_at: apt.updatedAt,
      })),
      columns,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("getAppointmentsRepo error:", error);
    throw error;
  }
};

/**
 * Get single appointment by ID
 */
export const getAppointment = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        client: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
        lawyer: {
          select: {
            id: true,
            fullName: true,
            specialization: true,
            email: true,
            phone: true,
          },
        },
        case: {
          select: {
            id: true,
            caseNumber: true,
            title: true,
          },
        },
        reschedules: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "appointment",
      resourceId: appointment.id,
      metadata: { status: appointment.status, type: appointment.type },
    });

    return {
      id: appointment.id,
      appointment_date: appointment.appointmentDate,
      start_time: appointment.startTime,
      end_time: appointment.endTime,
      duration: appointment.duration,
      type: appointment.type,
      status: appointment.status,
      subject: appointment.subject,
      description: appointment.description,
      meeting_type: appointment.meetingType,
      meeting_link: appointment.meetingLink,
      location: appointment.location,
      response_note: appointment.responseNote,
      responded_at: appointment.respondedAt,
      notes: appointment.notes,
      proposed_alternative_date: appointment.proposedAlternativeDate,
      client_id: appointment.clientId,
      client_name: appointment.client?.fullName,
      client_email: appointment.client?.email,
      client_phone: appointment.client?.phone,
      lawyer_id: appointment.lawyerId,
      lawyer_name: appointment.lawyer?.fullName,
      lawyer_specialization: appointment.lawyer?.specialization,
      lawyer_email: appointment.lawyer?.email,
      lawyer_phone: appointment.lawyer?.phone,
      case_id: appointment.caseId,
      case_number: appointment.case?.caseNumber,
      created_at: appointment.createdAt,
      updated_at: appointment.updatedAt,
      reschedule_history: appointment.reschedules,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("getAppointmentRepo error:", error);
    throw error;
  }
};

/**
 * Update appointment details
 */
export const updateAppointment = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { appointment_date, duration, type, description, notes } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    // Check if trying to update a completed/cancelled appointment
    if (["completed", "cancelled"].includes(appointment.status)) {
      throw {
        status: HTTP_FORBIDDEN,
        message: `Cannot update an appointment with status "${appointment.status}".`,
      };
    }

    const updateData = {};

    if (appointment_date) {
      updateData.appointmentDate = new Date(appointment_date);
    }

    if (duration !== undefined) updateData.duration = duration;
    if (type !== undefined) updateData.type = type;
    if (subject !== undefined) updateData.subject = subject;
    if (description !== undefined) updateData.description = description;
    if (notes !== undefined) updateData.notes = notes;
    if (start_time !== undefined)
      updateData.startTime = start_time ? new Date(start_time) : null;
    if (end_time !== undefined)
      updateData.endTime = end_time ? new Date(end_time) : null;
    if (meeting_type !== undefined) updateData.meetingType = meeting_type;
    if (meeting_link !== undefined) updateData.meetingLink = meeting_link;
    if (location !== undefined) updateData.location = location;
    if (reminder_at !== undefined)
      updateData.reminderAt = reminder_at ? new Date(reminder_at) : null;

    const updated = await prisma.appointmentRequest.update({
      where: { id },
      data: updateData,
      include: {
        client: { select: { id: true, fullName: true } },
        lawyer: { select: { id: true, fullName: true } },
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.APPOINTMENT_UPDATE,
      resourceType: "appointment",
      resourceId: id,
      metadata: updateData,
    });

    return {
      id: updated.id,
      appointment_date: updated.appointmentDate,
      start_time: updated.startTime,
      end_time: updated.endTime,
      duration: updated.duration,
      type: updated.type,
      status: updated.status,
      subject: updated.subject,
      description: updated.description,
      meeting_type: updated.meetingType,
      meeting_link: updated.meetingLink,
      location: updated.location,
      notes: updated.notes,
      client_name: updated.client?.fullName,
      lawyer_name: updated.lawyer?.fullName,
      updated_at: updated.updatedAt,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("updateAppointmentRepo error:", error);
    throw error;
  }
};

/**
 * Delete (soft delete) appointment
 */
export const deleteAppointment = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    // Only allow deletion of pending or rejected appointments
    if (!["pending", "rejected"].includes(appointment.status)) {
      throw {
        status: HTTP_FORBIDDEN,
        message: `Cannot delete appointment with status "${appointment.status}". Only pending or rejected appointments can be deleted.`,
      };
    }

    const deleted = await prisma.appointmentRequest.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.APPOINTMENT_DELETE,
      resourceType: "appointment",
      resourceId: id,
    });

    return {
      id: deleted.id,
      status: "deleted",
      message: "Appointment deleted successfully.",
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("deleteAppointmentRepo error:", error);
    throw error;
  }
};

// ===== APPOINTMENT STATUS ACTIONS =====

/**
 * Process an appointment decision (accept/confirm or reject)
 */
export const decision = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const {
    status,
    notes,
    response_note,
    reason,
    meeting_link,
    location,
    proposed_alternative_date,
  } = req.body;

  try {
    const organizationId = getOrganizationId(req.headers);
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const userId = getUserId(req.headers);
    const isAccept = ["confirmed", "approved"].includes(status);
    const action = isAccept ? "accept" : "reject";

    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      include: {
        lawyer: { select: { id: true } },
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    // Verify user is the lawyer
    if (appointment.lawyerId !== userId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: `Only the assigned lawyer can ${action} this appointment.`,
      };
    }

    if (appointment.status !== "pending") {
      throw {
        status: HTTP_CONFLICT,
        message: `Appointment is already ${appointment.status} and cannot be ${action}ed again.`,
      };
    }

    const updatePayload = {
      status: isAccept ? "confirmed" : "rejected",
      responseNote: response_note || notes || reason || null,
      respondedAt: new Date(),
    };

    if (isAccept) {
      if (meeting_link !== undefined) updatePayload.meetingLink = meeting_link;
      if (location !== undefined) updatePayload.location = location;
      if (notes !== undefined) updatePayload.notes = notes;
    } else {
      if (reason !== undefined) updatePayload.reasonForRejection = reason;
      if (proposed_alternative_date) {
        updatePayload.proposedAlternativeDate = new Date(
          proposed_alternative_date,
        );
      }
    }

    const updated = await prisma.appointmentRequest.update({
      where: { id },
      data: updatePayload,
      include: {
        client: { select: { fullName: true, email: true } },
        lawyer: { select: { fullName: true } },
      },
    });

    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.APPOINTMENT_UPDATE,
      resourceType: "appointment",
      resourceId: id,
      metadata: { status: updated.status, responseNote: updated.responseNote },
    });

    return {
      id: updated.id,
      status: updated.status,
      appointment_date: updated.appointmentDate,
      start_time: updated.startTime,
      end_time: updated.endTime,
      meeting_type: updated.meetingType,
      meeting_link: updated.meetingLink,
      location: updated.location,
      notes: updated.notes,
      response_note: updated.responseNote,
      responded_at: updated.respondedAt,
      proposed_alternative_date: updated.proposedAlternativeDate,
      client_name: updated.client?.fullName,
      client_email: updated.client?.email,
      lawyer_name: updated.lawyer?.fullName,
      reason_for_rejection: updated.reasonForRejection,
      updated_at: updated.updatedAt,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("decisionRepo error:", error);
    throw error;
  }
};

/**
 * Reschedule appointment
 */
export const rescheduleAppointment = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { new_date, reason } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }
    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    // Check if appointment can be rescheduled
    if (["completed", "no_show", "cancelled"].includes(appointment.status)) {
      throw {
        status: HTTP_FORBIDDEN,
        message: `Cannot reschedule appointment with status "${appointment.status}".`,
      };
    }

    const newDateObj = new Date(new_date);

    // Create reschedule record and update appointment in transaction
    const reschedule = await prisma.$transaction(async (tx) => {
      // Create reschedule record
      const rescheduleRecord = await tx.appointmentReschedule.create({
        data: {
          appointmentRequestId: id,
          originalDate: appointment.appointmentDate,
          newDate: newDateObj,
          reason: reason || null,
          requestedById: userId,
          status: "requested",
        },
      });

      const newStatus =
        userId === appointment.clientId ? "pending" : "rescheduled";

      // Update appointment
      const updated = await tx.appointmentRequest.update({
        where: { id },
        data: {
          appointmentDate: newDateObj,
          startTime: newDateObj,
          status: newStatus,
          proposedAlternativeDate: null,
          reasonForRejection: null,
        },
        include: {
          client: { select: { fullName: true } },
          lawyer: { select: { fullName: true } },
        },
      });

      return { reschedule: rescheduleRecord, appointment: updated };
    });
    console.log(`Reschedule transaction ${userId}`);
    // Audit log
    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.APPOINTMENT_UPDATE,
      resourceType: "appointment",
      resourceId: id,
      metadata: {
        originalDate: appointment.appointmentDate,
        newDate: newDateObj,
        reason,
      },
    });
    return {
      id: reschedule.appointment.id,
      status: reschedule.appointment.status,
      appointment_date: reschedule.appointment.appointmentDate,
      reschedule_id: reschedule.reschedule.id,
      reason: reschedule.reschedule.reason,
      client_name: reschedule.appointment.client?.fullName,
      lawyer_name: reschedule.appointment.lawyer?.fullName,
      updated_at: reschedule.appointment.updatedAt,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("rescheduleAppointmentRepo error:", error);
    throw error;
  }
};

export const updateAppointmentStatus = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const { status, notes } = req.body;

  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const appointment = await prisma.appointmentRequest.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
    });

    if (!appointment) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Appointment not found.",
      };
    }

    // Only lawyer or client can update the status
    if (![appointment.lawyerId, appointment.clientId].includes(userId)) {
      throw {
        status: HTTP_FORBIDDEN,
        message:
          "Only the lawyer or client can update this appointment status.",
      };
    }

    if (appointment.status === "cancelled") {
      throw {
        status: HTTP_CONFLICT,
        message: "Cancelled appointment cannot be updated.",
      };
    }

    if (appointment.status === "completed") {
      throw {
        status: HTTP_CONFLICT,
        message: "Completed appointment cannot be updated.",
      };
    }

    // Complete validation
    if (
      status === "completed" &&
      !["approved", "rescheduled"].includes(appointment.status)
    ) {
      throw {
        status: HTTP_CONFLICT,
        message: `Cannot complete appointment with status "${appointment.status}". Only approved or rescheduled appointments can be completed.`,
      };
    }

    const updated = await prisma.appointmentRequest.update({
      where: { id },
      data: {
        status,
        notes: notes || null,
      },
      include: {
        client: {
          select: {
            fullName: true,
          },
        },
        lawyer: {
          select: {
            fullName: true,
          },
        },
      },
    });

    await createAuditLog(context, {
      organizationId,
      userId,
      action: AUDIT_ACTIONS.APPOINTMENT_UPDATE,
      resourceType: "appointment",
      resourceId: id,
      metadata: {
        previous_status: appointment.status,
        new_status: status,
        notes,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      notes: updated.notes,
      client_name: updated.client?.fullName || null,
      lawyer_name: updated.lawyer?.fullName || null,
      updated_at: updated.updatedAt,
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("updateAppointmentStatusRepo error:", error);
    throw error;
  }
};

/**
 * Get available lawyers
 */
export const getLawyers = async (context) => {
  const { req } = context;
  try {
    let { page, size, sort, search } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const skip = (page - 1) * size;

    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }

    const sortFieldMap = {
      id: "id",
      name: "fullName",
      email: "email",
      specialization: "specialization",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    // Order by
    let orderBy = {
      fullName: "asc",
    };

    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");

      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    const where = {
      organizationId,
      deletedAt: null,
      status: "active",
      isGlobal: false,
      isClient: false,

      roleUsers: {
        some: {
          deletedAt: null,
        },
        none: {
          deletedAt: null,
          role: {
            slug: "admin",
          },
        },
      },
    };

    if (search?.trim()) {
      const searchValue = search.trim();

      where.OR = [
        {
          fullName: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          email: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          specialization: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
      ];
    }

    const [total, lawyers] = await Promise.all([
      prisma.user.count({
        where,
      }),

      prisma.user.findMany({
        where,
        orderBy,
        skip,
        take: size,
        select: {
          id: true,
          fullName: true,
          email: true,
          specialization: true,
          createdAt: true,
          updatedAt: true,
          roleUsers: {
            where: {
              deletedAt: null,
              role: {
                slug: {
                  not: "admin",
                },
              },
            },
            select: {
              role: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;
    const buildQuery = (newPage) => {
      const params = new URLSearchParams();
      params.set("page", newPage);
      params.set("size", size);
      params.set("sort", sort || "name");
      if (search?.trim()) {
        params.set("search", search.trim());
      }
      return `?${params.toString()}`;
    };
    const columns = {
      id: "ID",
      full_name: "FULL NAME",
      email: "EMAIL",
      specialization: "SPECIALIZATION",
      roles_id: "ROLE ID",
      role_name: "ROLE NAME",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };
    const items = lawyers.map((lawyer) => ({
      id: lawyer.id,
      full_name: lawyer.fullName,
      email: lawyer.email,
      specialization: lawyer.specialization,
      roles_id: lawyer.roleUsers[0]?.role?.id || null,
      role_name: lawyer.roleUsers[0]?.role?.slug || null,
      created_at: lawyer.createdAt,
      updated_at: lawyer.updatedAt,
    }));
    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "lawyer",
      metadata: { page, size, total },
    });

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total,
        last_page: lastPage,
        next_page_url: page < lastPage ? buildQuery(page + 1) : null,
        prev_page_url: page > 1 ? buildQuery(page - 1) : null,
      },
      items,
      columns,
    };
  } catch (error) {
    console.error("Error getting lawyers:", error);
    throw error;
  }
};

/**
 * Get single lawyer details
 */
export const getLawyer = async (context) => {
  const { req } = context;
  const { id } = req.params;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Organization context is required.",
      };
    }
    const lawyer = await prisma.userProfile.findFirst({
      where: {
        id,
        organizationId,
        deletedAt: null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        specialization: true,
        profileImage: true,
        createdAt: true,
        updatedAt: true,

        _count: {
          select: {
            assignedAppointments: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      },
    });

    if (!lawyer) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Lawyer not found.",
      };
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "lawyer",
      resourceId: lawyer.id,
      metadata: {
        fullName: lawyer.fullName,
        specialization: lawyer.specialization,
      },
    });

    return {
      id: lawyer.id,
      full_name: lawyer.fullName,
      email: lawyer.email,
      phone: lawyer.phone,
      specialization: lawyer.specialization,
      profile_image: lawyer.profileImage,
      total_appointments: lawyer._count.assignedAppointments,
      created_at: lawyer.createdAt,
      updated_at: lawyer.updatedAt,
    };
  } catch (error) {
    if (error.status) throw error;

    console.error("getLawyerRepo error:", error);
    throw error;
  }
};

/**
/**
 * Get Lawyer's Appointment Dashboard:
 * Returns summary counts (pending, today, upcoming) and lists of pending requests & upcoming appointments.
 */
export const getLawyerDashboard = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);
  const lawyerId = req.query.lawyer_id || userId;

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
    );
    const endOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      23,
      59,
      59,
      999,
    );

    const [
      pendingCount,
      todaysCount,
      upcomingCount,
      pendingRequests,
      todaysAppointments,
      upcomingAppointments,
    ] = await Promise.all([
      prisma.appointmentRequest.count({
        where: { organizationId, lawyerId, status: "pending", deletedAt: null },
      }),
      prisma.appointmentRequest.count({
        where: {
          organizationId,
          lawyerId,
          appointmentDate: { gte: startOfToday, lte: endOfToday },
          deletedAt: null,
        },
      }),
      prisma.appointmentRequest.count({
        where: {
          organizationId,
          lawyerId,
          appointmentDate: { gte: now },
          status: { in: ["pending", "confirmed", "approved", "rescheduled"] },
          deletedAt: null,
        },
      }),
      prisma.appointmentRequest.findMany({
        where: { organizationId, lawyerId, status: "pending", deletedAt: null },
        orderBy: { appointmentDate: "asc" },
        take: 20,
        include: {
          client: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          case: { select: { id: true, caseNumber: true, title: true } },
        },
      }),
      prisma.appointmentRequest.findMany({
        where: {
          organizationId,
          lawyerId,
          appointmentDate: { gte: startOfToday, lte: endOfToday },
          deletedAt: null,
        },
        orderBy: { appointmentDate: "asc" },
        include: {
          client: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          case: { select: { id: true, caseNumber: true, title: true } },
        },
      }),
      prisma.appointmentRequest.findMany({
        where: {
          organizationId,
          lawyerId,
          appointmentDate: { gte: now },
          status: { in: ["confirmed", "approved", "rescheduled"] },
          deletedAt: null,
        },
        orderBy: { appointmentDate: "asc" },
        take: 20,
        include: {
          client: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          case: { select: { id: true, caseNumber: true, title: true } },
        },
      }),
    ]);

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "appointment-dashboard-lawyer",
      metadata: {
        lawyerId,
        pendingCount,
        todaysCount,
        upcomingCount,
      },
    });

    return {
      summary: {
        pending_requests_count: pendingCount,
        todays_appointments_count: todaysCount,
        upcoming_count: upcomingCount,
      },
      pending_requests: pendingRequests.map((apt) => ({
        id: apt.id,
        client_id: apt.clientId,
        client_name: apt.client?.fullName,
        client_email: apt.client?.email,
        client_phone: apt.client?.phone,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        subject: apt.subject,
        description: apt.description,
        meeting_type: apt.meetingType,
        status: apt.status,
        case_id: apt.caseId,
        case_number: apt.case?.caseNumber,
        created_at: apt.createdAt,
      })),
      todays_appointments: todaysAppointments.map((apt) => ({
        id: apt.id,
        client_id: apt.clientId,
        client_name: apt.client?.fullName,
        client_email: apt.client?.email,
        client_phone: apt.client?.phone,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        subject: apt.subject,
        status: apt.status,
        meeting_type: apt.meetingType,
        meeting_link: apt.meetingLink,
        location: apt.location,
        case_id: apt.caseId,
        case_number: apt.case?.caseNumber,
      })),
      upcoming_appointments: upcomingAppointments.map((apt) => ({
        id: apt.id,
        client_id: apt.clientId,
        client_name: apt.client?.fullName,
        client_email: apt.client?.email,
        client_phone: apt.client?.phone,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        subject: apt.subject,
        status: apt.status,
        meeting_type: apt.meetingType,
        meeting_link: apt.meetingLink,
        location: apt.location,
        case_id: apt.caseId,
        case_number: apt.case?.caseNumber,
      })),
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("getLawyerDashboardRepo error:", error);
    throw error;
  }
};

/**
 * Get Client's Appointment Screen:
 * Returns upcoming appointments (with lawyer details) and past/completed history.
 */
export const getClientDashboard = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);
  const userId = getUserId(req.headers);
  const clientId = req.query.client_id || userId;

  try {
    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    const now = new Date();

    const [upcomingAppointments, pastAppointments] = await Promise.all([
      prisma.appointmentRequest.findMany({
        where: {
          organizationId,
          clientId,
          appointmentDate: { gte: now },
          status: { in: ["pending", "confirmed", "approved", "rescheduled"] },
          deletedAt: null,
        },
        orderBy: { appointmentDate: "asc" },
        include: {
          lawyer: {
            select: {
              id: true,
              fullName: true,
              specialization: true,
              email: true,
              phone: true,
            },
          },
          case: { select: { id: true, caseNumber: true, title: true } },
        },
      }),
      prisma.appointmentRequest.findMany({
        where: {
          organizationId,
          clientId,
          OR: [
            { appointmentDate: { lt: now } },
            { status: { in: ["completed", "rejected", "cancelled"] } },
          ],
          deletedAt: null,
        },
        orderBy: { appointmentDate: "desc" },
        take: 20,
        include: {
          lawyer: {
            select: {
              id: true,
              fullName: true,
              specialization: true,
              email: true,
              phone: true,
            },
          },
          case: { select: { id: true, caseNumber: true, title: true } },
        },
      }),
    ]);

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.APPOINTMENT_VIEW,
      resourceType: "appointment-dashboard-client",
      metadata: {
        clientId,
        upcomingCount: upcomingAppointments.length,
        pastCount: pastAppointments.length,
      },
    });

    return {
      upcoming: upcomingAppointments.map((apt) => ({
        id: apt.id,
        lawyer_id: apt.lawyerId,
        lawyer_name: apt.lawyer?.fullName,
        lawyer_specialization: apt.lawyer?.specialization,
        lawyer_email: apt.lawyer?.email,
        lawyer_phone: apt.lawyer?.phone,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        subject: apt.subject,
        description: apt.description,
        status: apt.status,
        meeting_type: apt.meetingType,
        meeting_link: apt.meetingLink,
        location: apt.location,
        response_note: apt.responseNote,
        responded_at: apt.respondedAt,
        case_id: apt.caseId,
        case_number: apt.case?.caseNumber,
      })),
      past: pastAppointments.map((apt) => ({
        id: apt.id,
        lawyer_id: apt.lawyerId,
        lawyer_name: apt.lawyer?.fullName,
        lawyer_specialization: apt.lawyer?.specialization,
        appointment_date: apt.appointmentDate,
        start_time: apt.startTime,
        end_time: apt.endTime,
        duration: apt.duration,
        type: apt.type,
        subject: apt.subject,
        status: apt.status,
        meeting_type: apt.meetingType,
        response_note: apt.responseNote,
        responded_at: apt.respondedAt,
        reason_for_rejection: apt.reasonForRejection,
      })),
    };
  } catch (error) {
    if (error.status) throw error;
    console.error("getClientDashboardRepo error:", error);
    throw error;
  }
};
