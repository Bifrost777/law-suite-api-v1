import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { getRawOrgEmailSettings } from "../repository/emailSettingsRepository.js";

dotenv.config({ path: `.env.${process.env.NODE_ENV || "development"}` });

/**
 * Default (system-level) transporter — used for platform emails
 * (OTP, activation, subscription reminders, payment notifications).
 */
export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/* =========================================================
   Organization SMTP Transporter Resolver (with cache)
   ========================================================= */

/**
 * In-memory cache for org SMTP transporters.
 * Key: organizationId, Value: { transporter, settings, createdAt }
 */
const orgTransporterCache = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Map SmtpEncryption enum to nodemailer transport options.
 */
const mapEncryptionToTransportOptions = (encryption, port) => {
  switch (encryption) {
    case "SSL":
      return { secure: true, requireTLS: false };
    case "TLS":
      return { secure: false, requireTLS: true };
    case "NONE":
    default:
      return { secure: false, requireTLS: false };
  }
};

/**
 * Get or create a Nodemailer transporter for an organization.
 * Returns { transporter, settings } if custom SMTP is configured and enabled.
 * Returns null if no custom SMTP or disabled.
 *
 * @param {string} organizationId
 * @returns {Promise<{ transporter: nodemailer.Transporter, settings: Object } | null>}
 */
export const getOrgTransporter = async (organizationId) => {
  if (!organizationId) return null;

  // Check cache first
  const cached = orgTransporterCache.get(organizationId);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    return { transporter: cached.transporter, settings: cached.settings };
  }

  // Fetch decrypted settings from DB
  const settings = await getRawOrgEmailSettings(organizationId);
  if (!settings) {
    // Remove stale cache entry if settings were deleted/disabled
    orgTransporterCache.delete(organizationId);
    return null;
  }

  const encryptionOpts = mapEncryptionToTransportOptions(
    settings.encryption,
    settings.port,
  );

  const orgTransporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    ...encryptionOpts,
    auth: {
      user: settings.username,
      pass: settings.password,
    },
  });

  // Store in cache
  orgTransporterCache.set(organizationId, {
    transporter: orgTransporter,
    settings,
    createdAt: Date.now(),
  });

  return { transporter: orgTransporter, settings };
};

/**
 * Invalidate cached transporter for an organization.
 * Call this when SMTP settings are updated or deleted.
 *
 * @param {string} organizationId
 */
export const invalidateOrgTransporterCache = (organizationId) => {
  if (organizationId) {
    orgTransporterCache.delete(organizationId);
  }
};
