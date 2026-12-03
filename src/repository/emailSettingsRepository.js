import prisma from "../config/prismaClient.js";
import {
  HTTP_NOT_FOUND,
  HTTP_BAD_REQUEST,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { createAuditLog } from "../services/auditLogService.js";
import { getOrganizationId, getUserId } from "../utils/helper.js";
import { encrypt, decrypt } from "../utils/cryptoHelper.js";


/**
 * Get organization email (SMTP) settings.
 * Returns settings with password masked.
 */
export const getOrgEmailSettingsRepo = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const settings = await prisma.organizationEmailSettings.findUnique({
      where: { organizationId, deletedAt: null },
    });

    if (!settings) {
      return null;
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_SETTINGS_VIEW,
      resourceType: "email-settings",
      resourceId: settings.id,
    });

    return {
      id: settings.id,
      organization_id: settings.organizationId,
      host: settings.host,
      port: settings.port,
      user_name: settings.username,
      password: decrypt(settings.password),
      encryption: settings.encryption,
      from_email: settings.fromEmail,
      from_name: settings.fromName,
      reply_to: settings.replyTo,
      is_enabled: settings.isEnabled,
      created_at: settings.createdAt,
      updated_at: settings.updatedAt,
    };
  } catch (error) {
    console.log(`Error in getOrgEmailSettingsRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Create organization email (SMTP) settings (POST).
 * Throws HTTP_CONFLICT if active settings already exist.
 */
export const createOrgEmailSettingsRepo = async (context) => {
  const { req } = context;
  const {
    host,
    port,
    username,
    password,
    encryption,
    fromEmail,
    fromName,
    replyTo,
    isEnabled,
  } = req.body;
  const organizationId = getOrganizationId(req.headers);
  const createdById = getUserId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const existingSettings = await prisma.organizationEmailSettings.findUnique({
      where: { organizationId },
    });

    if (existingSettings && existingSettings.deletedAt === null) {
      throw {
        status: 409,
        message:
          "Email settings already exist for this organization. Use PUT to update.",
      };
    }

    const encryptedPassword = encrypt(password);

    const dataToSave = {
      host,
      port,
      username,
      password: encryptedPassword,
      encryption: encryption || "TLS",
      fromEmail,
      fromName: fromName || null,
      replyTo: replyTo || null,
      isEnabled: isEnabled !== undefined ? isEnabled : true,
      deletedAt: null,
    };

    let result;
    if (existingSettings && existingSettings.deletedAt !== null) {
      // Re-enable soft-deleted settings
      result = await prisma.organizationEmailSettings.update({
        where: { organizationId },
        data: {
          ...dataToSave,
          createdById,
        },
      });
    } else {
      result = await prisma.organizationEmailSettings.create({
        data: {
          organizationId,
          createdById,
          ...dataToSave,
        },
      });
    }

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_SETTINGS_CREATE,
      resourceType: "email-settings",
      resourceId: result.id,
      metadata: {
        host: result.host,
        port: result.port,
        fromEmail: result.fromEmail,
        encryption: result.encryption,
        isEnabled: result.isEnabled,
      },
    });

    return {
      id: result.id,
      organization_id: result.organizationId,
      host: result.host,
      port: result.port,
      user_name: result.username,
      encryption: result.encryption,
      from_email: result.fromEmail,
      from_name: result.fromName,
      reply_to: result.replyTo,
      is_enabled: result.isEnabled,
      created_at: result.createdAt,
      updated_at: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error in createOrgEmailSettingsRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Update organization email (SMTP) settings (PUT).
 * Throws HTTP_NOT_FOUND if settings do not exist.
 */
export const updateOrgEmailSettingsRepo = async (context) => {
  const { req } = context;
  const {
    host,
    port,
    username,
    password,
    encryption,
    fromEmail,
    fromName,
    replyTo,
    isEnabled,
  } = req.body;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const existingSettings = await prisma.organizationEmailSettings.findUnique({
      where: { organizationId, deletedAt: null },
    });

    if (!existingSettings) {
      throw {
        status: HTTP_NOT_FOUND,
        message:
          "Email settings not found for this organization. Use POST to create.",
      };
    }

    const dataToUpdate = {};
    if (host !== undefined) dataToUpdate.host = host;
    if (port !== undefined) dataToUpdate.port = port;
    if (username !== undefined) dataToUpdate.username = username;
    if (password !== undefined && password !== "" && password !== "******") {
      dataToUpdate.password = encrypt(password);
    }
    if (encryption !== undefined) dataToUpdate.encryption = encryption;
    if (fromEmail !== undefined) dataToUpdate.fromEmail = fromEmail;
    if (fromName !== undefined) dataToUpdate.fromName = fromName;
    if (replyTo !== undefined) dataToUpdate.replyTo = replyTo;
    if (isEnabled !== undefined) dataToUpdate.isEnabled = isEnabled;

    const result = await prisma.organizationEmailSettings.update({
      where: { organizationId },
      data: dataToUpdate,
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_SETTINGS_UPDATE,
      resourceType: "email-settings",
      resourceId: result.id,
      metadata: {
        host: result.host,
        port: result.port,
        fromEmail: result.fromEmail,
        encryption: result.encryption,
        isEnabled: result.isEnabled,
      },
    });

    return {
      id: result.id,
      organization_id: result.organizationId,
      host: result.host,
      port: result.port,
      user_name: result.username,
      encryption: result.encryption,
      from_email: result.fromEmail,
      from_name: result.fromName,
      reply_to: result.replyTo,
      is_enabled: result.isEnabled,
      created_at: result.createdAt,
      updated_at: result.updatedAt,
    };
  } catch (error) {
    console.log(`Error in updateOrgEmailSettingsRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Legacy/Upsert helper.
 */
export const upsertOrgEmailSettingsRepo = async (context) => {
  const organizationId = getOrganizationId(context.req.headers);
  const existing = await prisma.organizationEmailSettings.findUnique({
    where: { organizationId, deletedAt: null },
  });

  if (existing) {
    return updateOrgEmailSettingsRepo(context);
  } else {
    return createOrgEmailSettingsRepo(context);
  }
};

/**
 * Soft-delete organization email (SMTP) settings.
 */
export const deleteOrgEmailSettingsRepo = async (context) => {
  const { req } = context;
  const organizationId = getOrganizationId(req.headers);

  try {
    if (!organizationId) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Organization not found",
      };
    }

    const existingSettings = await prisma.organizationEmailSettings.findUnique({
      where: { organizationId, deletedAt: null },
    });

    if (!existingSettings) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Email settings not found for this organization.",
      };
    }

    await prisma.organizationEmailSettings.update({
      where: { organizationId },
      data: { deletedAt: new Date() },
    });

    await createAuditLog(context, {
      organizationId,
      action: AUDIT_ACTIONS.EMAIL_SETTINGS_DELETE,
      resourceType: "email-settings",
      resourceId: existingSettings.id,
    });

    return;
  } catch (error) {
    console.log(`Error in deleteOrgEmailSettingsRepo: ${error.message}`);
    throw error;
  }
};

/**
 * Check whether a tenant organization (and optional recipient user) is ready to send operational emails.
 * Validates the full status hierarchy:
 * 1. Organization exists, status === 'active', deletedAt === null
 * 2. Tenant exists, status === 'active', deletedAt === null
 * 3. OrganizationEmailSettings exists, isEnabled === true, deletedAt === null
 * 4. Recipient User (if provided) exists, status === 'active', deletedAt === null
 *
 * @param {string} organizationId
 * @param {string|null} [recipientUserId=null]
 * @returns {Promise<{ isReady: boolean, reason?: string, settings?: Object }>}
 */
export const checkTenantEmailReadiness = async (
  organizationId,
  recipientUserId = null,
) => {
  try {
    if (!organizationId) {
      return { isReady: false, reason: "Organization ID is required." };
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        tenant: true,
        emailSettings: true,
      },
    });

    if (!org || org.deletedAt !== null) {
      return {
        isReady: false,
        reason: "Organization does not exist or has been deleted.",
      };
    }

    if (org.status !== "active") {
      return {
        isReady: false,
        reason: `Organization is not active (status: ${org.status}).`,
      };
    }

    if (!org.tenant || org.tenant.deletedAt !== null) {
      return {
        isReady: false,
        reason: "Tenant does not exist or has been deleted.",
      };
    }

    if (org.tenant.status !== "active") {
      return {
        isReady: false,
        reason: `Tenant is not active (status: ${org.tenant.status}).`,
      };
    }

    const settings = org.emailSettings;
    if (!settings || settings.deletedAt !== null) {
      return {
        isReady: false,
        reason: "Tenant SMTP settings are not configured.",
      };
    }

    if (!settings.isEnabled) {
      return {
        isReady: false,
        reason: "Tenant SMTP notifications are toggled OFF by admin.",
      };
    }

    if (recipientUserId) {
      const user = await prisma.user.findUnique({
        where: { id: recipientUserId },
        select: { id: true, status: true, deletedAt: true },
      });

      if (!user || user.deletedAt !== null) {
        return {
          isReady: false,
          reason: "Recipient user does not exist or has been deleted.",
        };
      }

      if (user.status !== "active") {
        return {
          isReady: false,
          reason: `Recipient user is not active (status: ${user.status}).`,
        };
      }
    }

    return {
      isReady: true,
      settings: {
        host: settings.host,
        port: settings.port,
        username: settings.username,
        password: decrypt(settings.password),
        encryption: settings.encryption,
        fromEmail: settings.fromEmail,
        fromName: settings.fromName,
        replyTo: settings.replyTo,
      },
    };
  } catch (error) {
    console.log(`Error in checkTenantEmailReadiness: ${error.message}`);
    return { isReady: false, reason: error.message };
  }
};

/**
 * Get raw (decrypted) email settings for sending emails.
 * Validates status hierarchy and returns null if unready/disabled.
 * Internal use only — not exposed via API.
 */
export const getRawOrgEmailSettings = async (organizationId) => {
  try {
    if (!organizationId) return null;

    const readiness = await checkTenantEmailReadiness(organizationId);
    if (!readiness.isReady) {
      return null;
    }

    return readiness.settings;
  } catch (error) {
    console.log(`Error in getRawOrgEmailSettings: ${error.message}`);
    return null;
  }
};
