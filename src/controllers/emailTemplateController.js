import {
  validateCreateEmailTemplate,
  validateUpdateEmailTemplate,
  validateToggleEmailTemplate,
  validatePreviewEmailTemplate,
  validateTestSendEmailTemplate,
} from "../models/emailTemplateModel.js";
import errorResponse from "../transformers/errorResponse.js";
import response from "../transformers/response.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_OK,
  HTTP_CREATED,
  HTTP_NOT_FOUND,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import * as emailTemplateRepository from "../repository/emailTemplateRepository.js";
import {
  TEMPLATE_TYPES_METADATA,
  DEFAULT_EMAIL_TEMPLATES,
} from "../utils/defaultEmailTemplates.js";
import { renderTemplate, getSampleDataForType } from "../utils/templateRenderer.js";
import { getOrgTransporter } from "../config/mail.config.js";
import { checkTenantEmailReadiness } from "../repository/emailSettingsRepository.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { createAuditLog } from "../services/auditLogService.js";

/**
 * GET /api/v1/settings/email-templates
 * List all email templates for the organization.
 */
export const getTemplates = async (req, res) => {
  const context = { req, res };
  try {
    const data = await emailTemplateRepository.listOrgEmailTemplatesRepo(context);
    return response(
      context,
      HTTP_OK,
      "Email templates retrieved successfully.",
      data
    );
  } catch (error) {
    console.log("Error fetching email templates:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/settings/email-templates/types
 * List all supported notification template types, descriptions, and available placeholder variables.
 */
export const getTemplateTypes = async (req, res) => {
  const context = { req, res };
  try {
    return response(
      context,
      HTTP_OK,
      "Template types and placeholder metadata retrieved successfully.",
      TEMPLATE_TYPES_METADATA
    );
  } catch (error) {
    console.log("Error fetching template types:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * GET /api/v1/settings/email-templates/:id
 * Retrieve single template details.
 */
export const getTemplateById = async (req, res) => {
  const context = { req, res };
  try {
    const data = await emailTemplateRepository.getOrgEmailTemplateByIdRepo(context);
    return response(
      context,
      HTTP_OK,
      "Email template retrieved successfully.",
      data
    );
  } catch (error) {
    console.log("Error fetching email template by ID:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email-templates
 * Create a new notification email template for the organization.
 */
export const createTemplate = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateEmailTemplate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const data = await emailTemplateRepository.createOrgEmailTemplateRepo(context);
    return response(
      context,
      HTTP_CREATED,
      "Email template created successfully.",
      data
    );
  } catch (error) {
    console.log("Error creating email template:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * PUT /api/v1/settings/email-templates/:id
 * Update template details (subject, body, name, isEnabled).
 */
export const updateTemplate = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateEmailTemplate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const data = await emailTemplateRepository.updateOrgEmailTemplateRepo(context);
    return response(
      context,
      HTTP_OK,
      "Email template updated successfully.",
      data
    );
  } catch (error) {
    console.log("Error updating email template:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * PATCH /api/v1/settings/email-templates/:id/toggle
 * Quick ON/OFF toggle switch for a notification template.
 */
export const toggleTemplate = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateToggleEmailTemplate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const data = await emailTemplateRepository.toggleOrgEmailTemplateRepo(context);
    const statusText = data.isEnabled ? "enabled (ON)" : "disabled (OFF)";
    return response(
      context,
      HTTP_OK,
      `Notification '${data.name}' ${statusText} successfully.`,
      data
    );
  } catch (error) {
    console.log("Error toggling email template:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * DELETE /api/v1/settings/email-templates/:id
 * Soft delete an email template.
 */
export const deleteTemplate = async (req, res) => {
  const context = { req, res };
  try {
    await emailTemplateRepository.deleteOrgEmailTemplateRepo(context);
    return response(
      context,
      HTTP_OK,
      "Email template deleted successfully.",
      null
    );
  } catch (error) {
    console.log("Error deleting email template:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email-templates/reset-defaults
 * Reset all templates to default legal system presets for the organization.
 */
export const resetToDefaults = async (req, res) => {
  const context = { req, res };
  try {
    const data = await emailTemplateRepository.resetOrgEmailTemplatesToDefaultsRepo(context);
    return response(
      context,
      HTTP_OK,
      "All notification templates reset to system defaults successfully.",
      data
    );
  } catch (error) {
    console.log("Error resetting email templates:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email-templates/preview
 * Generate a live preview of rendered HTML and subject using custom or sample variables.
 */
export const previewTemplate = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validatePreviewEmailTemplate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const { type, subject, body, variables = {} } = req.body;
    const sampleDefaults = type ? getSampleDataForType(type) : {};
    const mergedVariables = { ...sampleDefaults, ...variables };

    const renderedSubject = renderTemplate(subject || "", mergedVariables);
    const renderedBody = renderTemplate(body || "", mergedVariables);

    return response(
      context,
      HTTP_OK,
      "Template preview generated successfully.",
      {
        subject: renderedSubject,
        html: renderedBody,
        variablesUsed: mergedVariables,
      }
    );
  } catch (error) {
    console.log("Error previewing email template:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

/**
 * POST /api/v1/settings/email-templates/:id/test-send
 * Send a rendered test email for a template to a specified email address using custom SMTP.
 */
export const testSendTemplate = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateTestSendEmailTemplate(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`
      );
    }

    const organizationId = getOrganizationId(req.headers);
    if (!organizationId) {
      return response(context, HTTP_NOT_FOUND, "Organization not found.");
    }

    // Check organization email readiness
    const readiness = await checkTenantEmailReadiness(organizationId);
    if (!readiness.isReady) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `Cannot send test email: ${readiness.reason}`
      );
    }

    const template = await emailTemplateRepository.getOrgEmailTemplateByIdRepo(context);
    if (!template) {
      return response(context, HTTP_NOT_FOUND, "Email template not found.");
    }

    const { recipientEmail, variables = {} } = req.body;
    const sampleDefaults = getSampleDataForType(template.type);
    const mergedVariables = { ...sampleDefaults, ...variables };

    const renderedSubject = `[TEST] ${renderTemplate(template.subject, mergedVariables)}`;
    const renderedBody = renderTemplate(template.body, mergedVariables);

    const orgResult = await getOrgTransporter(organizationId);
    if (!orgResult) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        "Custom SMTP transporter is unavailable. Please verify SMTP settings."
      );
    }

    const { transporter: orgTransporter, settings } = orgResult;
    const fromAddress = `"${settings.fromName || "Law Suite"}" <${settings.fromEmail}>`;

    const mailOptions = {
      from: fromAddress,
      to: recipientEmail,
      subject: renderedSubject,
      html: renderedBody,
    };

    if (settings.replyTo) {
      mailOptions.replyTo = settings.replyTo;
    }

    await orgTransporter.sendMail(mailOptions);

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_TEMPLATE_TEST_SEND,
      resourceType: "email-template",
      resourceId: template.id,
      metadata: { recipientEmail, type: template.type },
    });

    return response(
      context,
      HTTP_OK,
      `Test email sent successfully to ${recipientEmail}.`,
      {
        recipientEmail,
        subject: renderedSubject,
      }
    );
  } catch (error) {
    console.log("Error in testSendTemplate:", error.message);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
