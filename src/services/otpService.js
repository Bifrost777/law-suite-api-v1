import twilio from "twilio";
import { otpTemplate } from "../templates/otpEmail.js";
import { activationTemplate } from "../templates/activationEmail.js";
import { subscriptionReminderTemplate } from "../templates/subscriptionReminderEmail.js";
import { taskReminderTemplate } from "../templates/taskReminderEmail.js";
import { caseStatusTemplate } from "../templates/caseStatusEmail.js";
import { paymentEmailTemplate } from "../templates/paymentEmail.js";
import { pendingPaymentReminderTemplate } from "../templates/pendingPaymentReminderEmail.js";
import { hearingReminderTemplate } from "../templates/hearingReminderEmail.js";
import { transporter, getOrgTransporter } from "../config/mail.config.js";
import { checkTenantEmailReadiness } from "../repository/emailSettingsRepository.js";
import { getOrgEmailTemplateByTypeRepo } from "../repository/emailTemplateRepository.js";
import { NOTIFICATION_TYPES } from "../utils/defaultEmailTemplates.js";
import { renderTemplate } from "../utils/templateRenderer.js";

const { accountSid, authToken, TWILIO_WHATSAPP } = process.env;

const client = twilio(accountSid, authToken);

export const sendAuthOtp = async ({ mobile, otp }) => {
  const to = `whatsapp:${mobile}`;

  try {
    const message = await client.messages.create({
      body: `Your verification OTP is ${otp}. Valid for 10 minutes.`,
      from: `whatsapp:${TWILIO_WHATSAPP}`,
      to,
    });
    return {
      success: true,
      sid: message.sid,
      status: message.status,
    };
  } catch (e) {
    console.error("WhatsApp OTP failed:", e.message);
    throw e;
  }
};

/* =========================================================
   System / Platform Emails (Default .env Transporter)
   ========================================================= */

export const sendOtpMail = async ({ to, otp, name }) => {
  try {
    const info = await transporter.sendMail({
      from: `"Law Suite" <${process.env.EMAIL_USER}>`,
      to,
      subject: "Verify your email",
      html: otpTemplate(otp, name),
    });

    return info;
  } catch (err) {
    console.error(err);
    throw { status: 500, message: "Failed to send OTP email" };
  }
};

export const sendActivationMail = async ({ to, name, tenantName }) => {
  try {
    const info = await transporter.sendMail({
      from: `"Law Suite" <${process.env.EMAIL_USER}>`,
      to,
      subject: "Your Law Suite account is activated!",
      html: activationTemplate(name, tenantName),
    });

    return info;
  } catch (err) {
    console.error("Failed to send activation email:", err);
    // Silent fail so payment/activation is not broken by email server issue
  }
};

export const sendSubscriptionReminderMail = async ({
  to,
  name,
  orgName,
  licenseName,
  endDate,
  daysRemaining = 2,
}) => {
  try {
    const info = await transporter.sendMail({
      from: `"Law Suite" <${process.env.EMAIL_USER}>`,
      to,
      subject: `Subscription Renewal Reminder - ${orgName} (Expires in ${daysRemaining} days)`,
      html: subscriptionReminderTemplate({
        name,
        orgName,
        licenseName,
        endDate,
        daysRemaining,
      }),
    });

    return info;
  } catch (err) {
    console.error("Failed to send subscription reminder email:", err?.message || err);
    throw err;
  }
};

export const sendPaymentNotificationMail = async ({
  to,
  name,
  orgName,
  planName,
  amount,
  transactionId,
  orderId,
  status,
  date,
  invoiceNumber,
  failureReason,
}) => {
  try {
    const isSuccess = status === "completed" || status === "success" || status === "PAID";
    const subject = isSuccess
      ? `Payment Successful - ${orgName || "Law Suite"}`
      : `Payment Failed - ${orgName || "Law Suite"}`;

    const info = await transporter.sendMail({
      from: `"Law Suite" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html: paymentEmailTemplate({
        name,
        orgName,
        planName,
        amount,
        transactionId,
        orderId,
        status,
        date,
        invoiceNumber,
        failureReason,
      }),
    });

    return info;
  } catch (err) {
    console.error("Failed to send payment notification email:", err?.message || err);
    // Non-blocking catch
  }
};

export const sendPendingPaymentReminderMail = async ({
  to,
  name,
  orgName,
  planName,
  amount,
  orderId,
  hoursRemaining,
  expiryDate,
}) => {
  try {
    const info = await transporter.sendMail({
      from: `"Law Suite" <${process.env.EMAIL_USER}>`,
      to,
      subject: `Pending Payment Reminder - ${orgName || "Law Suite"} (${hoursRemaining}h remaining)`,
      html: pendingPaymentReminderTemplate({
        name,
        orgName,
        planName,
        amount,
        orderId,
        hoursRemaining,
        expiryDate,
      }),
    });

    return info;
  } catch (err) {
    console.error("Failed to send pending payment reminder email:", err?.message || err);
    // Non-blocking catch
  }
};

/* =========================================================
   Tenant Operational Emails (Strict Tenant Custom SMTP & Templates)
   ========================================================= */

/**
 * Send Task Due Reminder Email
 * Checks organization readiness, active custom SMTP, and template ON/OFF toggle.
 */
export const sendTaskReminderMail = async ({
  to,
  name,
  taskTitle,
  taskNumber,
  dueDate,
  reminderLabel,
  organizationId,
  recipientUserId = null,
}) => {
  try {
    if (!organizationId) {
      console.log(`[TaskReminder] No organizationId provided. Skipping email to ${to}.`);
      return null;
    }

    // 1. Validate status hierarchy: Org active, Tenant active, User active, SMTP isEnabled
    const readiness = await checkTenantEmailReadiness(organizationId, recipientUserId);
    if (!readiness.isReady) {
      console.log(`[TaskReminder] Skipping email to ${to} for org ${organizationId}: ${readiness.reason}`);
      return null;
    }

    // 2. Check Organization Email Template and ON/OFF toggle
    const template = await getOrgEmailTemplateByTypeRepo(
      organizationId,
      NOTIFICATION_TYPES.TASK_REMINDER
    );

    if (!template || !template.isEnabled) {
      console.log(
        `[TaskReminder] Notification alert 'task_reminder' is ${
          !template ? "not configured" : "toggled OFF"
        } for org ${organizationId}. Skipping email to ${to}.`
      );
      return null;
    }

    // 3. Obtain Org Transporter
    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      console.log(`[TaskReminder] Custom SMTP transporter unavailable for org ${organizationId}. Skipping email to ${to}.`);
      return null;
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || "Law Suite"}" <${settings.fromEmail}>`;

    const variables = {
      name: name || "Counsel",
      taskTitle: taskTitle || "Assigned Task",
      taskNumber: taskNumber || "-",
      dueDate: dueDate || "-",
      reminderLabel: reminderLabel || "Due soon",
      orgName: settings.fromName || "Law Suite",
    };

    const renderedSubject = renderTemplate(template.subject, variables);
    const renderedBody = renderTemplate(template.body, variables);

    const mailOptions = {
      from: fromAddress,
      to,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    const info = await orgTransporter.sendMail(mailOptions);
    return info;
  } catch (err) {
    console.error("Failed to send task reminder email:", err?.message || err);
    throw err;
  }
};

/**
 * Send Case Status Update Email
 * Checks organization readiness, active custom SMTP, and template ON/OFF toggle.
 */
export const sendCaseStatusUpdateMail = async ({
  to,
  clientName,
  caseTitle,
  caseNumber,
  previousStatus,
  newStatus,
  orgName,
  remarks,
  organizationId,
  recipientUserId = null,
}) => {
  try {
    if (!organizationId) {
      console.log(`[CaseStatusUpdate] No organizationId provided. Skipping email to ${to}.`);
      return null;
    }

    // 1. Validate status hierarchy: Org active, Tenant active, User active, SMTP isEnabled
    const readiness = await checkTenantEmailReadiness(organizationId, recipientUserId);
    if (!readiness.isReady) {
      console.log(`[CaseStatusUpdate] Skipping email to ${to} for org ${organizationId}: ${readiness.reason}`);
      return null;
    }

    // 2. Check Organization Email Template and ON/OFF toggle
    const template = await getOrgEmailTemplateByTypeRepo(
      organizationId,
      NOTIFICATION_TYPES.CASE_STATUS_UPDATE
    );

    if (!template || !template.isEnabled) {
      console.log(
        `[CaseStatusUpdate] Notification alert 'case_status_update' is ${
          !template ? "not configured" : "toggled OFF"
        } for org ${organizationId}. Skipping email to ${to}.`
      );
      return null;
    }

    // 3. Obtain Org Transporter
    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      console.log(`[CaseStatusUpdate] Custom SMTP transporter unavailable for org ${organizationId}. Skipping email to ${to}.`);
      return null;
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || orgName || "Law Suite"}" <${settings.fromEmail}>`;

    const variables = {
      clientName: clientName || "Valued Client",
      caseTitle: caseTitle || "Legal Case",
      caseNumber: caseNumber || "-",
      previousStatus: previousStatus || "-",
      newStatus: newStatus || "-",
      remarks: remarks || "Status updated by legal counsel.",
      orgName: orgName || settings.fromName || "Law Suite",
    };

    const renderedSubject = renderTemplate(template.subject, variables);
    const renderedBody = renderTemplate(template.body, variables);

    const mailOptions = {
      from: fromAddress,
      to,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    const info = await orgTransporter.sendMail(mailOptions);
    return info;
  } catch (err) {
    console.error("Failed to send case status update email:", err?.message || err);
    // Non-blocking catch
  }
};

/**
 * Send Court Hearing Reminder Email
 * Checks organization readiness, active custom SMTP, and template ON/OFF toggle.
 */
export const sendHearingReminderMail = async ({
  to,
  clientName,
  caseTitle,
  caseNumber,
  hearingDate,
  hearingTime,
  courtName,
  courtNumber,
  courtRoom,
  judgeName,
  benchName,
  purpose,
  agenda,
  orgName,
  organizationId,
  recipientUserId = null,
}) => {
  try {
    if (!organizationId) {
      console.log(`[HearingReminder] No organizationId provided. Skipping email to ${to}.`);
      return null;
    }

    // 1. Validate status hierarchy: Org active, Tenant active, User active, SMTP isEnabled
    const readiness = await checkTenantEmailReadiness(organizationId, recipientUserId);
    if (!readiness.isReady) {
      console.log(`[HearingReminder] Skipping email to ${to} for org ${organizationId}: ${readiness.reason}`);
      return null;
    }

    // 2. Check Organization Email Template and ON/OFF toggle
    const template = await getOrgEmailTemplateByTypeRepo(
      organizationId,
      NOTIFICATION_TYPES.HEARING_REMINDER
    );

    if (!template || !template.isEnabled) {
      console.log(
        `[HearingReminder] Notification alert 'hearing_reminder' is ${
          !template ? "not configured" : "toggled OFF"
        } for org ${organizationId}. Skipping email to ${to}.`
      );
      return null;
    }

    // 3. Obtain Org Transporter
    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      console.log(`[HearingReminder] Custom SMTP transporter unavailable for org ${organizationId}. Skipping email to ${to}.`);
      return null;
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || orgName || "Law Suite"}" <${settings.fromEmail}>`;

    const variables = {
      clientName: clientName || "Valued Client",
      caseTitle: caseTitle || "Legal Matter",
      caseNumber: caseNumber || "-",
      hearingDate: hearingDate || "-",
      hearingTime: hearingTime || "-",
      courtName: courtName || "-",
      courtNumber: courtNumber || "-",
      courtRoom: courtRoom || "-",
      judgeName: judgeName || "-",
      benchName: benchName || "-",
      purpose: purpose || agenda || "Court Hearing",
      agenda: agenda || purpose || "-",
      orgName: orgName || settings.fromName || "Law Suite",
    };

    const renderedSubject = renderTemplate(template.subject, variables);
    const renderedBody = renderTemplate(template.body, variables);

    const mailOptions = {
      from: fromAddress,
      to,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    const info = await orgTransporter.sendMail(mailOptions);
    return info;
  } catch (err) {
    console.error("Failed to send hearing reminder email:", err?.message || err);
    throw err;
  }
};

/**
 * Send Appointment Reminder Email
 * Checks organization readiness, active custom SMTP, and template ON/OFF toggle.
 */
export const sendAppointmentReminderMail = async ({
  to,
  clientName,
  lawyerName,
  appointmentDate,
  appointmentTime,
  meetingType,
  meetingLink,
  location,
  subject,
  orgName,
  organizationId,
  recipientUserId = null,
}) => {
  try {
    if (!organizationId) {
      console.log(`[AppointmentReminder] No organizationId provided. Skipping email to ${to}.`);
      return null;
    }

    const readiness = await checkTenantEmailReadiness(organizationId, recipientUserId);
    if (!readiness.isReady) {
      console.log(`[AppointmentReminder] Skipping email to ${to} for org ${organizationId}: ${readiness.reason}`);
      return null;
    }

    const template = await getOrgEmailTemplateByTypeRepo(
      organizationId,
      NOTIFICATION_TYPES.APPOINTMENT_REMINDER
    );

    if (!template || !template.isEnabled) {
      console.log(
        `[AppointmentReminder] Notification alert 'appointment_reminder' is ${
          !template ? "not configured" : "toggled OFF"
        } for org ${organizationId}. Skipping email to ${to}.`
      );
      return null;
    }

    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      console.log(`[AppointmentReminder] Custom SMTP transporter unavailable for org ${organizationId}. Skipping email to ${to}.`);
      return null;
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || orgName || "Law Suite"}" <${settings.fromEmail}>`;

    const variables = {
      clientName: clientName || "Valued Client",
      lawyerName: lawyerName || "Counsel",
      appointmentDate: appointmentDate || "-",
      appointmentTime: appointmentTime || "-",
      meetingType: meetingType || "Consultation",
      meetingLink: meetingLink || "-",
      location: location || "-",
      subject: subject || "Legal Consultation",
      orgName: orgName || settings.fromName || "Law Suite",
    };

    const renderedSubject = renderTemplate(template.subject, variables);
    const renderedBody = renderTemplate(template.body, variables);

    const mailOptions = {
      from: fromAddress,
      to,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    const info = await orgTransporter.sendMail(mailOptions);
    return info;
  } catch (err) {
    console.error("Failed to send appointment reminder email:", err?.message || err);
    // Non-blocking catch
  }
};

/**
 * Send Document Expiry Notice Email
 * Checks organization readiness, active custom SMTP, and template ON/OFF toggle.
 */
export const sendDocumentExpiryMail = async ({
  to,
  clientName,
  documentName,
  documentType,
  caseNumber,
  caseTitle,
  expiryDate,
  daysRemaining,
  orgName,
  organizationId,
  recipientUserId = null,
}) => {
  try {
    if (!organizationId) {
      console.log(`[DocumentExpiry] No organizationId provided. Skipping email to ${to}.`);
      return null;
    }

    const readiness = await checkTenantEmailReadiness(organizationId, recipientUserId);
    if (!readiness.isReady) {
      console.log(`[DocumentExpiry] Skipping email to ${to} for org ${organizationId}: ${readiness.reason}`);
      return null;
    }

    const template = await getOrgEmailTemplateByTypeRepo(
      organizationId,
      NOTIFICATION_TYPES.DOCUMENT_EXPIRY
    );

    if (!template || !template.isEnabled) {
      console.log(
        `[DocumentExpiry] Notification alert 'document_expiry' is ${
          !template ? "not configured" : "toggled OFF"
        } for org ${organizationId}. Skipping email to ${to}.`
      );
      return null;
    }

    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      console.log(`[DocumentExpiry] Custom SMTP transporter unavailable for org ${organizationId}. Skipping email to ${to}.`);
      return null;
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || orgName || "Law Suite"}" <${settings.fromEmail}>`;

    const variables = {
      clientName: clientName || "Valued Client",
      documentName: documentName || "Document",
      documentType: documentType || "-",
      caseNumber: caseNumber || "-",
      caseTitle: caseTitle || "-",
      expiryDate: expiryDate || "-",
      daysRemaining: daysRemaining || "-",
      orgName: orgName || settings.fromName || "Law Suite",
    };

    const renderedSubject = renderTemplate(template.subject, variables);
    const renderedBody = renderTemplate(template.body, variables);

    const mailOptions = {
      from: fromAddress,
      to,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    const info = await orgTransporter.sendMail(mailOptions);
    return info;
  } catch (err) {
    console.error("Failed to send document expiry email:", err?.message || err);
    // Non-blocking catch
  }
};
