import { TEMPLATE_TYPES_METADATA } from "./defaultEmailTemplates.js";

/**
 * Render a template string by replacing `{{key}}` tokens with provided values.
 *
 * @param {string} templateString - Raw template text or HTML containing `{{key}}` tokens.
 * @param {Record<string, any>} variables - Key-value map of variable values.
 * @returns {string} - Rendered string with placeholders populated.
 */
export const renderTemplate = (templateString, variables = {}) => {
  if (!templateString || typeof templateString !== "string") {
    return "";
  }

  return templateString.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      const val = variables[key];
      return val !== null && val !== undefined ? String(val) : "";
    }
    // Return original match if variable not provided
    return match;
  });
};

/**
 * Render both subject and body of a template object.
 *
 * @param {{ subject: string, body: string }} template - Email template object.
 * @param {Record<string, any>} variables - Variables to substitute.
 * @returns {{ subject: string, html: string }}
 */
export const renderEmail = (template, variables = {}) => {
  if (!template) {
    return { subject: "", html: "" };
  }

  const subject = renderTemplate(template.subject || "", variables);
  const html = renderTemplate(template.body || "", variables);

  return { subject, html };
};

/**
 * Get sample placeholder data for a given notification type.
 *
 * @param {string} type - NotificationType enum value.
 * @returns {Record<string, any>}
 */
export const getSampleDataForType = (type) => {
  const metadata = TEMPLATE_TYPES_METADATA.find((item) => item.type === type);
  return metadata?.sampleData || { orgName: "Law Suite Demo Org" };
};
