/**
 * User-specific helper utilities.
 * Contains field mappings, transformers, and Prisma select objects
 * used across the user management layer.
 */

// =========================================================
// Sensitive fields to exclude from all responses
// =========================================================
export const SENSITIVE_FIELDS = [
  "password",
  "twoFactorSecret",
  "failedLoginAttempts",
  "accountLockedUntil",
];

// =========================================================
// Snake_case → camelCase field mapping
// =========================================================
export const USER_FIELD_MAP = {
  full_name: "fullName",
  first_name: "firstName",
  last_name: "lastName",
  user_name: "userName",
  profile_image: "profileImage",
  bar_council_number: "barCouncilNumber",
  experience_years: "experienceYears",
  pin_code: "pinCode",
  aadhar_number: "aadharNumber",
  pan_number: "panNumber",
};

// Fields that are the same in both request and Prisma
export const USER_SAME_FIELDS = [
  "email",
  "phone",
  "gender",
  "dob",
  "profileImage",
  "specialization",
  "address",
  "city",
  "district",
  "state",
  "country",
];

/**
 * Map validated request body (snake_case) to Prisma data (camelCase)
 * @param {Object} body - Validated request body
 * @returns {Object} Prisma-compatible data object
 */
export const mapToPrismaData = (body) => {
  const data = {};

  // Map renamed fields
  for (const [snakeKey, camelKey] of Object.entries(USER_FIELD_MAP)) {
    if (body[snakeKey] !== undefined) {
      data[camelKey] = body[snakeKey] || null;
    }
  }

  // Map same-name fields
  for (const field of USER_SAME_FIELDS) {
    if (body[field] !== undefined) {
      data[field] = body[field] || null;
    }
  }

  // Specialization should default to empty array, not null
  if (body.specialization !== undefined) {
    data.specialization = body.specialization || [];
  }

  return data;
};

/**
 * Transform a Prisma user record to the API response format.
 * Strips sensitive fields and maps camelCase → snake_case.
 * @param {Object} user - Prisma user record
 * @returns {Object|null} Transformed user object
 */
export const userTransformer = (user) => {
  if (!user) return null;

  return {
    id: user.id,
    full_name: user.fullName,
    first_name: user.firstName,
    last_name: user.lastName,
    email: user.email,
    user_name: user.userName,
    phone: user.phone,
    gender: user.gender,
    dob: user.dob,
    profile_image: user.profileImage,
    bar_council_number: user.barCouncilNumber,
    specialization: user.specialization,
    experience_years: user.experienceYears,
    status: user.status,
    email_verified: user.emailVerified,
    phone_verified: user.phoneVerified,
    address: user.address,
    city: user.city,
    district: user.district,
    state: user.state,
    country: user.country,
    pin_code: user.pinCode,
    aadhar_number: user.aadharNumber,
    pan_number: user.panNumber,
    two_factor_enabled: user.twoFactorEnabled,
    is_client: user.isClient,
    client_type: user.clientType,
    organization_id: user.organizationId,
    subscription_id: user.subscriptionId ?? null,
    subscription: user.subscription
      ? {
          id: user.subscription.id,
          status: user.subscription.status,
          license_id: user.subscription.licenseId,
          license_name: user.subscription.license?.name || null,
        }
      : null,
    last_login_at: user.lastLoginAt,
    role_id: user.roleUsers?.[0]?.role?.id ?? null,
    role_name: user.roleUsers?.[0]?.role?.name ?? null,
    created_at: user.createdAt,
    updated_at: user.updatedAt,
  };
};

/**
 * Prisma select object for user queries — excludes sensitive fields.
 */
export const userSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  email: true,
  userName: true,
  phone: true,
  gender: true,
  dob: true,
  profileImage: true,
  barCouncilNumber: true,
  specialization: true,
  experienceYears: true,
  status: true,
  emailVerified: true,
  phoneVerified: true,
  address: true,
  city: true,
  district: true,
  state: true,
  country: true,
  pinCode: true,
  aadharNumber: true,
  panNumber: true,
  twoFactorEnabled: true,
  isClient: true,
  clientType: true,
  organizationId: true,
  subscriptionId: true,
  subscription: {
    select: {
      id: true,
      status: true,
      licenseId: true,
      license: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};
