export const ENV_DEV = "development";

/**
 * Informational (1xx): Request received, continuing process.
 */
export const HTTP_CONTINUE = 100;
export const HTTP_SWITCHING_PROTOCOLS = 101;
export const HTTP_PROCESSING = 102; // RFC2518: WebDAV; Processing request

/**
 * Success (2xx): The action was successfully received, understood, and accepted.
 */
export const HTTP_OK = 200;
export const HTTP_CREATED = 201;
export const HTTP_ACCEPTED = 202;
export const HTTP_NON_AUTHORITATIVE_INFORMATION = 203;
export const HTTP_NO_CONTENT = 204;
export const HTTP_RESET_CONTENT = 205;
export const HTTP_PARTIAL_CONTENT = 206;
export const HTTP_MULTI_STATUS = 207; // RFC4918: WebDAV; Multiple status codes
export const HTTP_ALREADY_REPORTED = 208; // RFC5842: WebDAV; Already reported
export const HTTP_IM_USED = 226; // RFC3229: Delta encoding in HTTP

/**
 * Redirection (3xx): Further action must be taken to complete the request.
 */
export const HTTP_MULTIPLE_CHOICES = 300;
export const HTTP_MOVED_PERMANENTLY = 301;
export const HTTP_FOUND = 302;
export const HTTP_SEE_OTHER = 303;
export const HTTP_NOT_MODIFIED = 304;
export const HTTP_USE_PROXY = 305;
export const HTTP_RESERVED = 306; // No longer used
export const HTTP_TEMPORARY_REDIRECT = 307;
export const HTTP_PERMANENTLY_REDIRECT = 308; // RFC7238: Permanent redirect

/**
 * Client Error (4xx): The request contains bad syntax or cannot be fulfilled.
 */
export const HTTP_BAD_REQUEST = 400;
export const HTTP_UNAUTHORIZED = 401;
export const HTTP_PAYMENT_REQUIRED = 402; // Reserved for future use
export const HTTP_FORBIDDEN = 403;
/**
 * HTTP_NOT_FOUND (404): The requested resource could not be found.
 * Note: This is sometimes used to mask whether there was an UNAUTHORIZED (401) or
 * FORBIDDEN (403) error, for security reasons.
 */
export const HTTP_NOT_FOUND = 404;
export const HTTP_METHOD_NOT_ALLOWED = 405;
export const HTTP_NOT_ACCEPTABLE = 406;
export const HTTP_PROXY_AUTHENTICATION_REQUIRED = 407;
export const HTTP_REQUEST_TIMEOUT = 408;
export const HTTP_CONFLICT = 409;
export const HTTP_GONE = 410;
export const HTTP_LENGTH_REQUIRED = 411;
export const HTTP_PRECONDITION_FAILED = 412;
export const HTTP_REQUEST_ENTITY_TOO_LARGE = 413;
export const HTTP_REQUEST_URI_TOO_LONG = 414;
export const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
export const HTTP_REQUESTED_RANGE_NOT_SATISFIABLE = 416;
export const HTTP_EXPECTATION_FAILED = 417;
export const HTTP_I_AM_A_TEAPOT = 418; // RFC2324: April Fools' joke; "I'm a teapot"
export const HTTP_UNPROCESSABLE_ENTITY = 422; // RFC4918: WebDAV; Unprocessable entity
export const HTTP_LOCKED = 423; // RFC4918: WebDAV; Resource locked
export const HTTP_FAILED_DEPENDENCY = 424; // RFC4918: WebDAV; Failed dependency
export const HTTP_RESERVED_FOR_WEBDAV_ADVANCED_COLLECTIONS_EXPIRED_PROPOSAL = 425; // RFC2817: Reserved
export const HTTP_UPGRADE_REQUIRED = 426; // RFC2817: Upgrade required
export const HTTP_PRECONDITION_REQUIRED = 428; // RFC6585: Precondition required
export const HTTP_TOO_MANY_REQUESTS = 429; // RFC6585: Too many requests
export const HTTP_REQUEST_HEADER_FIELDS_TOO_LARGE = 431; // RFC6585: Header fields too large

/**
 * Server Error (5xx): The server failed to fulfill a valid request.
 */
export const HTTP_INTERNAL_SERVER_ERROR = 500;
export const HTTP_NOT_IMPLEMENTED = 501;
export const HTTP_BAD_GATEWAY = 502;
export const HTTP_SERVICE_UNAVAILABLE = 503;
export const HTTP_GATEWAY_TIMEOUT = 504;
export const HTTP_VERSION_NOT_SUPPORTED = 505;
export const HTTP_VARIANT_ALSO_NEGOTIATES_EXPERIMENTAL = 506; // RFC2295: Variant negotiation
export const HTTP_INSUFFICIENT_STORAGE = 507; // RFC4918: WebDAV; Insufficient storage
export const HTTP_LOOP_DETECTED = 508; // RFC5842: WebDAV; Loop detected
export const HTTP_NOT_EXTENDED = 510; // RFC2774: Not extended
export const HTTP_NETWORK_AUTHENTICATION_REQUIRED = 511; // RFC6585: Network authentication required

/**
 * Standardized Audit Log Action Constants
 */
export const AUDIT_ACTIONS = {
  // Authentication & Sessions
  AUTH_LOGIN: "auth-login",
  AUTH_LOGOUT: "auth-logout",
  AUTH_OTP_LOGIN: "auth-otp-login",
  AUTH_TOKEN_REFRESH: "auth-token-refresh",
  ADMIN_FORCE_LOGOUT: "admin-force-logout",
  AUTH_FORGOT_PASSWORD_VERIFY_OTP: "auth-verify-forgot-password-otp",
  AUTH_PASSWORD_RESET: "auth-password-reset",
  AUTH_EMAIL_VERIFY_INITIATE: "auth-initiate-email-verification",
  AUTH_EMAIL_VERIFY: "auth-verify-email-otp",

  // Audit Logs Viewing & Export
  AUDIT_LOG_VIEW: "audit-log-view",
  AUDIT_LOG_EXPORT: "audit-log-export",

  // User Management
  USER_VIEW: "user-view",
  USER_CREATE: "user-create",
  USER_UPDATE: "user-update",
  USER_DELETE: "user-delete",
  USER_STATUS_CHANGE: "user-status-change",
  USER_ASSIGN_ROLE: "user-assign-role",
  USER_REMOVE_ROLE: "user-remove-role",

  // Roles & Permissions
  ROLE_VIEW: "role-view",
  ROLE_CREATE: "role-create",
  ROLE_UPDATE: "role-update",
  ROLE_DELETE: "role-delete",
  PERMISSION_VIEW: "permission-view",
  PERMISSION_ASSIGN: "permission-assign",
  PERMISSION_REVOKE: "permission-revoke",

  // Plans & Licenses (Super Admin)
  PLAN_VIEW: "plan-view",
  PLAN_CREATE: "plan-create",
  PLAN_UPDATE: "plan-update",
  PLAN_DELETE: "plan-delete",
  LICENSE_VIEW: "license-view",
  LICENSE_CREATE: "license-create",
  LICENSE_UPDATE: "license-update",
  LICENSE_DELETE: "license-delete",
  LICENSE_ASSIGN: "license-assign",
  LICENSE_REVOKE: "license-revoke",

  // Tenants & Organizations
  TENANT_VIEW: "tenant-view",
  TENANT_CREATE: "tenant-create",
  TENANT_UPDATE: "tenant-update",
  TENANT_DELETE: "tenant-delete",
  ORGANIZATION_VIEW: "organization-view",
  ORGANIZATION_UPDATE: "organization-update",

  // Subscriptions & Payments
  SUBSCRIPTION_VIEW: "subscription-view",
  SUBSCRIPTION_CREATE: "subscription-create",
  SUBSCRIPTION_UPDATE: "subscription-update",
  SUBSCRIPTION_CANCEL: "subscription-cancel",
  SUBSCRIPTION_RENEW: "subscription-renew",
  ORGANIZATION_LICENSE_ADD: "add-organization-license",
  PAYMENT_VIEW: "payment-view",
  PAYMENT_PROCESS: "payment-process",
  INVOICE_VIEW: "invoice-view",
  TRANSACTION_VIEW: "transaction-view",
  RECONCILIATION_VIEW: "reconciliation-view",

  // Tasks & Sub-Resources
  TASK_VIEW: "task-view",
  TASK_CREATE: "task-create",
  TASK_UPDATE: "task-update",
  TASK_DELETE: "task-delete",
  TASK_CATEGORY_VIEW: "task-category-view",
  TASK_CATEGORY_CREATE: "task-category-create",
  TASK_CATEGORY_UPDATE: "task-category-update",
  TASK_CATEGORY_DELETE: "task-category-delete",
  TASK_CHECKLIST_VIEW: "task-checklist-view",
  TASK_CHECKLIST_CREATE: "task-checklist-create",
  TASK_CHECKLIST_UPDATE: "task-checklist-update",
  TASK_CHECKLIST_COMPLETE: "task-checklist-complete",
  TASK_CHECKLIST_REOPEN: "task-checklist-reopen",
  TASK_CHECKLIST_DELETE: "task-checklist-delete",
  TASK_CHECKLIST_REORDER: "task-checklist-reorder",
  TASK_NOTE_VIEW: "task-note-view",
  TASK_NOTE_CREATE: "task-note-create",
  TASK_NOTE_UPDATE: "task-note-update",
  TASK_NOTE_DELETE: "task-note-delete",

  // Time Entries (for all resources)
  TIME_ENTRY_VIEW: "time-entry-view",
  TIME_ENTRY_CREATE: "time-entry-create",
  TIME_ENTRY_UPDATE: "time-entry-update",
  TIME_ENTRY_DELETE: "time-entry-delete",

  // Cases & Case Categories
  CASE_VIEW: "case-view",
  CASE_REPORT_VIEW: "case-report-view",
  CASE_CREATE: "case-create",
  CASE_UPDATE: "case-update",
  CASE_DELETE: "case-delete",
  CASE_CATEGORY_VIEW: "case-category-view",
  CASE_CATEGORY_CREATE: "case-category-create",
  CASE_CATEGORY_UPDATE: "case-category-update",
  CASE_CATEGORY_DELETE: "case-category-delete",
  CASE_MEMBER_ADD: "case-member-add",
  CASE_MEMBER_REMOVE: "case-member-remove",
  CASE_MILESTONE_VIEW: "case-milestone-view",
  CASE_MILESTONE_CREATE: "case-milestone-create",
  CASE_MILESTONE_UPDATE: "case-milestone-update",
  CASE_MILESTONE_DELETE: "case-milestone-delete",
  CASE_MILESTONE_COMPLETE: "case-milestone-complete",
  CASE_MILESTONE_REOPEN: "case-milestone-reopen",
  CASE_MILESTONE_REORDER: "case-milestone-reorder",
  CASE_NOTE_VIEW: "case-note-view",
  CASE_NOTE_CREATE: "case-note-create",
  CASE_NOTE_UPDATE: "case-note-update",
  CASE_NOTE_DELETE: "case-note-delete",

  // Documents & Versions
  DOCUMENT_VIEW: "document-view",
  DOCUMENT_CREATE: "document-create",
  DOCUMENT_UPDATE: "document-update",
  DOCUMENT_DELETE: "document-delete",
  DOCUMENT_VERSION_VIEW: "document-version-view",
  DOCUMENT_VERSION_CREATE: "document-version-create",
  DOCUMENT_VERSION_RESTORE: "document-version-restore",
  DOCUMENT_VERSION_DELETE: "document-version-delete",
  TRASH_RESTORE: "trash-restore",
  TRASH_PERMANENT_DELETE: "trash-permanent-delete",
  TRASH_CLEAR_ALL: "trash-clear-all",
  EXPIRED_RESTORE: "expired-restore",
  EXPIRED_PERMANENT_DELETE: "expired-permanent-delete",

  // Calendar & Productivity
  CALENDAR_VIEW: "calendar-view",
  PRODUCTIVITY_VIEW: "productivity-view",

  // Clients
  CLIENT_VIEW: "client-view",
  CLIENT_CREATE: "client-create",
  CLIENT_UPDATE: "client-update",
  CLIENT_DELETE: "client-delete",

  // Settings & Taxes
  SETTINGS_VIEW: "settings-view",
  SETTINGS_UPDATE: "settings-update",
  TAX_VIEW: "tax-view",
  TAX_CREATE: "tax-create",
  TAX_UPDATE: "tax-update",
  TAX_DELETE: "tax-delete",

  // Appointments, Hearings & Storage
  APPOINTMENT_VIEW: "appointment-view",
  APPOINTMENT_CREATE: "appointment-create",
  APPOINTMENT_UPDATE: "appointment-update",
  APPOINTMENT_DELETE: "appointment-delete",
  HEARING_VIEW: "hearing-view",
  HEARING_CREATE: "hearing-create",
  HEARING_UPDATE: "hearing-update",
  HEARING_DELETE: "hearing-delete",
  STORAGE_VIEW: "storage-view",
  STORAGE_MANAGE: "storage-manage",
  STORAGE_CONFIG_VIEW: "storage-config-view",
  STORAGE_CONFIG_UPDATE: "storage-config-update",

  // Email Settings
  EMAIL_SETTINGS_VIEW: "email-settings-view",
  EMAIL_SETTINGS_CREATE: "email-settings-create",
  EMAIL_SETTINGS_UPDATE: "email-settings-update",
  EMAIL_SETTINGS_DELETE: "email-settings-delete",
  EMAIL_SETTINGS_TEST: "email-settings-test",

  // Email Templates & Notification Alerts
  EMAIL_TEMPLATE_VIEW: "email-template-view",
  EMAIL_TEMPLATE_CREATE: "email-template-create",
  EMAIL_TEMPLATE_UPDATE: "email-template-update",
  EMAIL_TEMPLATE_DELETE: "email-template-delete",
  EMAIL_TEMPLATE_TOGGLE: "email-template-toggle",
  EMAIL_TEMPLATE_RESET_DEFAULTS: "email-template-reset-defaults",
  EMAIL_TEMPLATE_TEST_SEND: "email-template-test-send",
};
