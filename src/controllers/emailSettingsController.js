import nodemailer from "nodemailer";
import {
  validateCreateEmailSettings,
  validateUpdateEmailSettings,
  validateSaveEmailSettings,
  validateTestEmailSettings,
} from "../models/emailSettingsModel.js";
import errorResponse from "../transformers/errorResponse.js";
import response from "../transformers/response.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_OK,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import * as emailSettingsRepository from "../repository/emailSettingsRepository.js";
import { invalidateOrgTransporterCache } from "../config/mail.config.js";
import { getOrganizationId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";

/**
 * GET /api/v1/settings/email
 * Retrieve organization email (SMTP) settings.
 */
export const getEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const data = await emailSettingsRepository.getOrgEmailSettingsRepo(context);
    return response(
      context,
      HTTP_OK,
      data
        ? "Email settings retrieved successfully."
        : "No email settings configured for this organization.",
      data,
    );
  } catch (error) {
    console.log("Error fetching email settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email
 * Create organization email (SMTP) settings.
 */
export const createEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateEmailSettings(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data =
      await emailSettingsRepository.createOrgEmailSettingsRepo(context);

    // Invalidate cached transporter so next email uses new settings
    invalidateOrgTransporterCache(data.organizationId);

    return response(
      context,
      HTTP_OK,
      "Email settings created successfully.",
      data,
    );
  } catch (error) {
    console.log("Error creating email settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * PUT /api/v1/settings/email
 * Update organization email (SMTP) settings.
 */
export const updateEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateEmailSettings(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data =
      await emailSettingsRepository.updateOrgEmailSettingsRepo(context);

    // Invalidate cached transporter so next email uses updated settings
    invalidateOrgTransporterCache(data.organizationId);

    return response(
      context,
      HTTP_OK,
      "Email settings updated successfully.",
      data,
    );
  } catch (error) {
    console.log("Error updating email settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * Legacy save handler (alias to upsert).
 */
export const saveEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateSaveEmailSettings(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data =
      await emailSettingsRepository.upsertOrgEmailSettingsRepo(context);

    // Invalidate cached transporter so next email uses new settings
    invalidateOrgTransporterCache(data.organizationId);

    return response(
      context,
      HTTP_OK,
      "Email settings saved successfully.",
      data,
    );
  } catch (error) {
    console.log("Error saving email settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * DELETE /api/v1/settings/email
 * Soft-delete organization email (SMTP) settings.
 */
export const deleteEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const organizationId = getOrganizationId(req.headers);

    const data =
      await emailSettingsRepository.deleteOrgEmailSettingsRepo(context);

    // Invalidate cached transporter
    invalidateOrgTransporterCache(organizationId);

    return response(
      context,
      HTTP_OK,
      "Email settings deleted successfully.",
      data,
    );
  } catch (error) {
    console.log("Error deleting email settings:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email/test
 * Test SMTP connection with provided credentials and send a test email.
 */
export const testEmailSettings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateTestEmailSettings(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const { host, port, username, password, encryption, fromEmail, recipientEmail } =
      req.body;

    // Map encryption to nodemailer options
    const secure = encryption === "SSL";
    const requireTLS = encryption === "TLS";

    // Create a transient transporter for testing
    const testTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS,
      auth: {
        user: username,
        pass: password,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });

    // Verify connection
    await testTransporter.verify();

    // Send test email
    await testTransporter.sendMail({
      from: `"SMTP Test" <${fromEmail}>`,
      to: recipientEmail,
      subject: "Law Suite - SMTP Configuration Test",
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2 style="color: #1f2937;">✅ SMTP Configuration Test Successful</h2>
          <p>Your SMTP settings are working correctly.</p>
          <table style="border-collapse: collapse; margin-top: 16px;">
            <tr><td style="padding: 4px 12px; font-weight: bold;">Host:</td><td style="padding: 4px 12px;">${host}</td></tr>
            <tr><td style="padding: 4px 12px; font-weight: bold;">Port:</td><td style="padding: 4px 12px;">${port}</td></tr>
            <tr><td style="padding: 4px 12px; font-weight: bold;">Encryption:</td><td style="padding: 4px 12px;">${encryption || "TLS"}</td></tr>
            <tr><td style="padding: 4px 12px; font-weight: bold;">From:</td><td style="padding: 4px 12px;">${fromEmail}</td></tr>
          </table>
          <p style="margin-top: 16px; color: #6b7280; font-size: 12px;">This is an automated test email from Law Suite.</p>
        </div>
      `,
    });

    // Close connection
    testTransporter.close();

    // Audit log
    const organizationId = getOrganizationId(req.headers);
    if (organizationId) {
      await createAuditLog(context, {
        organizationId,
        action: AUDIT_ACTIONS.EMAIL_SETTINGS_TEST,
        resourceType: "email-settings",
        metadata: { host, port, encryption, fromEmail, recipientEmail },
      });
    }

    return response(
      context,
      HTTP_OK,
      "SMTP test successful. Test email sent.",
      { host, port, encryption, fromEmail, recipientEmail },
    );
  } catch (error) {
    console.log("SMTP test failed:", error.message);

    // Return user-friendly SMTP error
    const smtpMessage =
      error.code === "ECONNREFUSED"
        ? "Connection refused. Check host and port."
        : error.code === "EAUTH"
          ? "Authentication failed. Check username and password."
          : error.code === "ESOCKET"
            ? "Socket error. Check encryption settings and port."
            : error.responseCode
              ? `SMTP error ${error.responseCode}: ${error.response}`
              : `SMTP test failed: ${error.message}`;

    return response(context, HTTP_BAD_REQUEST, smtpMessage);
  }
};
