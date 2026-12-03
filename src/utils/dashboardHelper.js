/**
 * Dashboard helper utilities for date handling and role determination.
 */

/**
 * Resolve date range filters for dashboard metrics.
 * Supports explicit dates, preset strings, and partial range filters (from only / to only).
 * Returns isFiltered: false when no date parameters are provided.
 *
 * @param {Object} query - Request query object
 * @returns {Object} { fromDate, toDate, nextDayToDate, isFiltered }
 */
export const resolveDashboardDates = (query = {}) => {
  const {
    from_date,
    from,
    start_date,
    to_date,
    to,
    end_date,
    range,
    preset,
    period,
  } = query;

  const fromStr = from_date || from || start_date;
  const toStr = to_date || to || end_date;
  const presetRange = (range || preset || period || "").toLowerCase();

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();
  const currentDate = now.getUTCDate();

  let fromDate = null;
  let toDate = null;
  let nextDayToDate = null;
  let isFiltered = false;

  if (fromStr || toStr) {
    isFiltered = true;
    if (fromStr) {
      fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    }
    if (toStr) {
      toDate = new Date(`${toStr}T23:59:59.999Z`);
      nextDayToDate = new Date(toDate.getTime() + 1);
    }
  } else if (presetRange) {
    isFiltered = true;
    switch (presetRange) {
      case "today": {
        fromDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 23, 59, 59, 999));
        break;
      }
      case "yesterday": {
        fromDate = new Date(Date.UTC(currentYear, currentMonth, currentDate - 1, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate - 1, 23, 59, 59, 999));
        break;
      }
      case "this_week":
      case "last_7_days": {
        fromDate = new Date(Date.UTC(currentYear, currentMonth, currentDate - 6, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 23, 59, 59, 999));
        break;
      }
      case "last_30_days": {
        fromDate = new Date(Date.UTC(currentYear, currentMonth, currentDate - 29, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 23, 59, 59, 999));
        break;
      }
      case "this_year": {
        fromDate = new Date(Date.UTC(currentYear, 0, 1, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 23, 59, 59, 999));
        break;
      }
      case "this_month": {
        fromDate = new Date(Date.UTC(currentYear, currentMonth, 1, 0, 0, 0, 0));
        toDate = new Date(Date.UTC(currentYear, currentMonth, currentDate, 23, 59, 59, 999));
        break;
      }
      default: {
        isFiltered = false;
        break;
      }
    }
    if (toDate) {
      nextDayToDate = new Date(toDate.getTime() + 1);
    }
  }

  return {
    fromDate,
    toDate,
    nextDayToDate,
    isFiltered,
  };
};

/**
 * Build Prisma date field filter object based on resolved date range metadata.
 * Supports partial ranges (from only, to only, both) or returns empty object if not filtered.
 *
 * @param {string} fieldName - Name of the date field in Prisma model (e.g., "createdAt")
 * @param {Object} dateInfo - Date resolution metadata { fromDate, nextDayToDate, isFiltered }
 * @returns {Object} Prisma condition object, e.g. { createdAt: { gte, lt } } or {}
 */
export const buildDateFieldFilter = (fieldName, dateInfo = {}) => {
  const { fromDate, nextDayToDate, isFiltered } = dateInfo;
  if (!isFiltered || !fieldName) return {};

  const filter = {};
  if (fromDate) filter.gte = fromDate;
  if (nextDayToDate) filter.lt = nextDayToDate;

  return Object.keys(filter).length > 0 ? { [fieldName]: filter } : {};
};

/**
 * Determine dashboard user role type based on user flags and assigned role slug.
 *
 * Precedence:
 * 1. SUPER_ADMIN (isGlobal = true OR role slug in ["super_admin", "super-admin", "superadmin"])
 * 2. CLIENT (isClient = true)
 * 3. ORG_ADMIN (belongs to org, not global, not client, role slug = "admin")
 * 4. EMPLOYEE (belongs to org, not global, not client, non-admin role)
 *
 * @param {Object} user - User record from Prisma including roleUsers.role
 * @returns {string} "SUPER_ADMIN" | "CLIENT" | "ORG_ADMIN" | "EMPLOYEE"
 */
export const determineUserRole = (user) => {
  if (!user) return null;

  // Extract role slugs
  const roleSlugs = (user.roleUsers || []).map((ru) =>
    (ru.role?.slug || ru.role?.name || "").toLowerCase()
  );

  const superAdminSlugs = ["super_admin", "super-admin", "superadmin"];
  const isSuperAdminRole = roleSlugs.some((slug) => superAdminSlugs.includes(slug));

  if (user.isGlobal || isSuperAdminRole) {
    return "SUPER_ADMIN";
  }

  if (user.isClient) {
    return "CLIENT";
  }

  const isAdminRole = roleSlugs.includes("admin");
  if (user.organizationId && isAdminRole) {
    return "ORG_ADMIN";
  }

  if (user.organizationId) {
    return "EMPLOYEE";
  }

  return null;
};
