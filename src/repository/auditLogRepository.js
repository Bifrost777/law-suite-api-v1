import prisma from "../config/prismaClient.js";
import {
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_INTERNAL_SERVER_ERROR,
  AUDIT_ACTIONS,
} from "../utils/constants.js";
import { getUserId, getOrganizationId } from "../utils/helper.js";


const SORT_FIELD_MAP = {
  created_at: "createdAt",
  action: "action",
  resource_type: "resourceType",
  status: "status",
  email: "user.email",
  user_email: "user.email",
  role: "user.roleUsers.role.name",
  role_name: "user.roleUsers.role.name",
};

/**
 * Build reusable search OR conditions matching case-insensitively across
 * action, resourceType, email, fullName, role name, and role slug.
 */
const buildSearchConditions = (searchTerm) => {
  if (!searchTerm?.trim()) return [];
  const term = searchTerm.trim();
  return [
    { action: { contains: term, mode: "insensitive" } },
    { resourceType: { contains: term, mode: "insensitive" } },
    { user: { email: { contains: term, mode: "insensitive" } } },
    { user: { fullName: { contains: term, mode: "insensitive" } } },
    {
      user: {
        roleUsers: {
          some: {
            deletedAt: null,
            role: {
              OR: [
                { name: { contains: term, mode: "insensitive" } },
                { slug: { contains: term, mode: "insensitive" } },
              ],
            },
          },
        },
      },
    },
  ];
};

/**
 * Resolve current authenticated user + active roles.
 */
const resolveActor = async (req) => {
  const currentUserId =
    req.user?.sub ||
    req.user?.id ||
    req.headers?.["x-user-id"] ||
    (await getUserId(req.headers));
  if (!currentUserId) {
    throw { status: HTTP_FORBIDDEN, message: "Authentication required." };
  }

  const currentUser = await prisma.user.findUnique({
    where: { id: currentUserId },
    include: {
      organization: true,
      roleUsers: {
        where: { deletedAt: null },
        include: { role: true },
      },
    },
  });

  if (!currentUser) {
    throw { status: HTTP_FORBIDDEN, message: "Authenticated user not found." };
  }

  const roleSlugs = currentUser.roleUsers
    .map((ru) => ru.role?.slug)
    .filter(Boolean);

  return {
    currentUserId,
    currentUser,
    roleSlugs,
    isSuperAdmin: roleSlugs.includes("super-admin"),
    isOrgAdmin: roleSlugs.includes("admin"),
  };
};

const USER_WITH_ORG_AND_ROLE_SELECT = {
  select: {
    id: true,
    fullName: true,
    email: true,
    status: true,
    organization: { select: { id: true, name: true } },
    roleUsers: {
      where: { deletedAt: null },
      select: { role: { select: { id: true, slug: true, name: true } } },
    },
  },
};

// ─── 1. Employee Access & Audit Logs (Merged list & by ID) ───────────

export const getEmployeeAuditLogs = async (context) => {
  const { req } = context;
  const actor = await resolveActor(req);

  try {
    const targetEmployeeId =
      req.params?.employee_id || req.query?.employee_id || null;

    // Security Check: Non-admins can only view their own logs
    if (!actor.isOrgAdmin && !actor.isSuperAdmin) {
      if (targetEmployeeId && targetEmployeeId !== actor.currentUserId) {
        throw {
          status: HTTP_FORBIDDEN,
          message: "You are only allowed to view your own audit logs.",
        };
      }
    }

    const effectiveEmployeeId =
      !actor.isOrgAdmin && !actor.isSuperAdmin
        ? actor.currentUserId
        : targetEmployeeId;

    const orgId = actor.isOrgAdmin
      ? actor.currentUser.organizationId
      : req.query.organization_id;

    // If an admin requests a specific employee, verify employee belongs to org
    if (effectiveEmployeeId && actor.isOrgAdmin) {
      const employee = await prisma.user.findFirst({
        where: {
          id: effectiveEmployeeId,
          ...(orgId ? { organizationId: orgId } : {}),
        },
      });

      if (!employee) {
        throw {
          status: HTTP_NOT_FOUND,
          message: "User not found in your organization.",
        };
      }
    }

    let {
      page,
      size,
      sort,
      action,
      user_id,
      role_id,
      role,
      status,
      resource_type,
      email,
      search,
      from,
      to,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const order = sort?.startsWith("-") ? "desc" : "asc";
    const sortField = (sort || "-created_at").replace("-", "");
    const prismaSortField = SORT_FIELD_MAP[sortField] || "createdAt";
    const orderBy =
      prismaSortField === "user.email"
        ? { user: { email: order } }
        : { [prismaSortField]: order };

    const targetUserFilter = effectiveEmployeeId || user_id;

    const where = {
      ...(orgId && { organizationId: orgId }),
      ...(targetUserFilter && {
        OR: [
          { userId: targetUserFilter },
          { targetUserId: targetUserFilter },
        ],
      }),
      ...(action && { action }),
      ...(status && { status }),
      ...(resource_type && { resourceType: resource_type }),
      ...(from || to
        ? {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }
        : {}),
    };

    if (role_id) {
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            roleId: role_id,
            deletedAt: null,
          },
        },
      };
    }

    if (role?.trim()) {
      const roleTerm = role.trim();
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            deletedAt: null,
            role: {
              OR: [
                { slug: { contains: roleTerm, mode: "insensitive" } },
                { name: { contains: roleTerm, mode: "insensitive" } },
              ],
            },
          },
        },
      };
    }

    if (email?.trim()) {
      where.user = {
        ...(where.user || {}),
        email: { contains: email.trim(), mode: "insensitive" },
      };
    }

    if (search?.trim()) {
      const searchConditions = buildSearchConditions(search);
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: USER_WITH_ORG_AND_ROLE_SELECT,
          targetUser: USER_WITH_ORG_AND_ROLE_SELECT,
        },
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const mappedItems = items.map((item) => {
      const primaryRole =
        item.user?.roleUsers?.[0]?.role?.name ||
        item.user?.roleUsers?.[0]?.role?.slug ||
        item.metadata?.role_slug ||
        "Employee";
      const orgName =
        item.user?.organization?.name ||
        actor.currentUser?.organization?.name ||
        "ABC Law Firm";

      return {
        id: item.id,
        user_id: item.userId || effectiveEmployeeId || "EMP-001",
        name: item.user?.fullName || "Employee User",
        email: item.user?.email || null,
        role: primaryRole,
        organization: orgName,
        account_status: item.user?.status || "ACTIVE",
        action: item.action,
        status: (item.status || "SUCCESS").toUpperCase(),
        resource_type: item.resourceType || null,
        resource_id: item.resourceId || null,
        ip_address: item.ipAddress || "127.0.0.1",
        device_type: item.metadata?.device_type || "Desktop",
        browser: item.metadata?.browser || "Chrome",
        created_at: item.createdAt,
      };
    });

    const columns = {
      id: "ID",
      user_id: "USER ID",
      name: "NAME",
      email: "EMAIL",
      role: "ROLE",
      organization: "ORGANIZATION",
      account_status: "ACCOUNT STATUS",
      action: "ACTION",
      status: "STATUS",
      resource_type: "RESOURCE TYPE",
      resource_id: "RESOURCE ID",
      ip_address: "IP ADDRESS",
      device_type: "DEVICE TYPE",
      browser: "BROWSER",
      created_at: "CREATED AT",
    };

    return {
      status: "Success",
      data: {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
          next_page_url:
            page < lastPage ? `?page=${page + 1}&size=${size}` : null,
          prev_page_url: page > 1 ? `?page=${page - 1}&size=${size}` : null,
        },
        items: mappedItems,
        columns,
      },
    };
  } catch (error) {
    console.error("getEmployeeAuditLogsRepo error:", error);
    throw {
      status: error.status || HTTP_INTERNAL_SERVER_ERROR,
      message: error.message || "Failed to get employee access & audit logs",
    };
  }
};

export const getEmployeeAuditLogsById = getEmployeeAuditLogs;

// ─── 2. Session Timeout & Activity Logout (Access History) ─────────

export const getAccessHistory = async (context) => {
  const { req } = context;
  const actor = await resolveActor(req);

  try {
    let {
      page,
      size,
      sort,
      action,
      user_id,
      role_id,
      role,
      status,
      resource_type,
      email,
      search,
      from,
      to,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const order = sort?.startsWith("-") ? "desc" : "asc";
    const sortField = (sort || "-created_at").replace("-", "");
    const prismaSortField = SORT_FIELD_MAP[sortField] || "createdAt";
    const orderBy =
      prismaSortField === "user.email"
        ? { user: { email: order } }
        : { [prismaSortField]: order };

    const defaultAuthActions = [
      "auth-login",
      "auth-logout",
      "auth-token-refresh",
      "auth-otp-login",
    ];

    const where = {
      action: action ? action : { in: defaultAuthActions },
      ...(status && { status }),
      ...(resource_type && { resourceType: resource_type }),
    };

    if (from || to) {
      where.createdAt = {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      };
    }

    // Role Scoping
    if (actor.isSuperAdmin) {
      if (user_id) where.userId = user_id;
    } else if (actor.isOrgAdmin) {
      where.organizationId = actor.currentUser.organizationId;
      if (user_id) where.userId = user_id;
    } else {
      where.userId = actor.currentUserId;
    }

    if (role_id) {
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            roleId: role_id,
            deletedAt: null,
          },
        },
      };
    }

    if (role?.trim()) {
      const roleTerm = role.trim();
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            deletedAt: null,
            role: {
              OR: [
                { slug: { contains: roleTerm, mode: "insensitive" } },
                { name: { contains: roleTerm, mode: "insensitive" } },
              ],
            },
          },
        },
      };
    }

    if (email?.trim()) {
      where.user = {
        ...(where.user || {}),
        email: { contains: email.trim(), mode: "insensitive" },
      };
    }

    if (search?.trim()) {
      const searchConditions = buildSearchConditions(search);
      where.AND = [{ OR: searchConditions }];
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: USER_WITH_ORG_AND_ROLE_SELECT,
        },
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const mappedItems = items.map((item) => {
      const primaryRole =
        item.user?.roleUsers?.[0]?.role?.name ||
        item.user?.roleUsers?.[0]?.role?.slug ||
        "Lawyer";
      const orgName = item.user?.organization?.name || "ABC Law Firm";
      const loginTime = item.createdAt;
      const lastActivityTime =
        item.metadata?.last_activity_at || item.createdAt;
      const defaultExpiry = new Date(
        new Date(loginTime).getTime() + 8 * 60 * 60 * 1000,
      ).toISOString();

      const isLogoutAction = item.action === "auth-logout";

      return {
        tenant_id: item.organizationId || null,
        tenant_name: orgName,
        user_id: item.userId,
        user_name: item.user?.fullName || "unknown",
        email: item.user?.email || null,
        role: primaryRole,
        account_status: item.user?.status,
        device: item.metadata?.device_type || "unknown",
        browser: item.metadata?.browser || "unknown",
        os: item.metadata?.os || "unknown",
        ip_address: item.ipAddress || "unknown",
        login_at: loginTime,
        last_activity_at: lastActivityTime,
        expires_at: item.metadata?.expires_at || defaultExpiry,
        logout_at:
          item.metadata?.logout_at || (isLogoutAction ? item.createdAt : null),
        logout_reason:
          item.metadata?.logout_reason ||
          (isLogoutAction ? "user_logout" : null),
        is_active: !isLogoutAction && !item.metadata?.logout_at,
      };
    });

    const columns = {
      tenant_id: "TENANT ID",
      tenant_name: "TENANT NAME",
      user_id: "USER ID",
      user_name: "USER NAME",
      email: "EMAIL",
      role: "ROLE",
      account_status: "ACCOUNT STATUS",
      device: "DEVICE",
      browser: "BROWSER",
      os: "OS",
      ip_address: "IP ADDRESS",
      login_at: "LOGIN AT",
      last_activity_at: "LAST ACTIVITY AT",
      expires_at: "EXPIRES AT",
      logout_at: "LOGOUT AT",
      logout_reason: "LOGOUT REASON",
      is_active: "IS ACTIVE",
    };

    return {
      status: "Success",
      data: {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
          next_page_url:
            page < lastPage ? `?page=${page + 1}&size=${size}` : null,
          prev_page_url: page > 1 ? `?page=${page - 1}&size=${size}` : null,
        },
        items: mappedItems,
        columns,
      },
    };
  } catch (error) {
    console.error("getAccessHistoryRepo error:", error);
    throw {
      status: error.status || HTTP_INTERNAL_SERVER_ERROR,
      message: error.message || "Failed to get session access history logs",
    };
  }
};

// ─── 3. Platform-wide Activity Logs (Super Admin Only) ───────────────

export const getPlatformAuditLogs = async (context) => {
  const { req } = context;
  const actor = await resolveActor(req);

  try {
    if (!actor.isSuperAdmin) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Access restricted to super administrators.",
      };
    }

    let {
      page,
      size,
      sort,
      action,
      user_id,
      role_id,
      role,
      status,
      resource_type,
      email,
      search,
      from,
      to,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const order = sort?.startsWith("-") ? "desc" : "asc";
    const sortField = (sort || "-created_at").replace("-", "");
    const prismaSortField = SORT_FIELD_MAP[sortField] || "createdAt";
    const orderBy =
      prismaSortField === "user.email"
        ? { user: { email: order } }
        : { [prismaSortField]: order };

    const where = {
      NOT: [
        { user: { roleUsers: { some: { role: { slug: { in: ["super-admin", "superadmin"] } } } } } },
      ],
      AND: [
        {
          OR: [
            { action: { notIn: [AUDIT_ACTIONS.AUTH_LOGIN, "auth-login", AUDIT_ACTIONS.AUTH_OTP_LOGIN, "auth-otp-login"] } },
            {
              action: { in: [AUDIT_ACTIONS.AUTH_LOGIN, "auth-login", AUDIT_ACTIONS.AUTH_OTP_LOGIN, "auth-otp-login"] },
              user: {
                roleUsers: {
                  some: {
                    role: {
                      slug: { in: ["admin", "tenant-admin"] },
                    },
                  },
                },
              },
            },
          ],
        },
      ],
      ...(action && { action }),
      ...(user_id && { userId: user_id }),
      ...(status && { status }),
      ...(resource_type && { resourceType: resource_type }),
      ...(from || to
        ? {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }
        : {}),
    };

    if (role_id) {
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            roleId: role_id,
            deletedAt: null,
          },
        },
      };
    }

    if (role?.trim()) {
      const roleTerm = role.trim();
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            deletedAt: null,
            role: {
              OR: [
                { slug: { contains: roleTerm, mode: "insensitive" } },
                { name: { contains: roleTerm, mode: "insensitive" } },
              ],
            },
          },
        },
      };
    }

    if (email?.trim()) {
      where.user = {
        ...(where.user || {}),
        email: { contains: email.trim(), mode: "insensitive" },
      };
    }

    if (search?.trim()) {
      const searchConditions = buildSearchConditions(search);
      where.AND.push({ OR: searchConditions });
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: USER_WITH_ORG_AND_ROLE_SELECT,
        },
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;

    const mappedItems = items.map((item) => {
      const primaryRole = item.user?.roleUsers?.[0]?.role;
      return {
        tenant_id: item.organizationId || item.user?.organizationId || null,
        tenant_name: item.user?.organization?.name || item.metadata?.tenantName || null,
        user_name: item.user?.fullName || item.metadata?.fullName || "System User",
        user_email: item.user?.email || item.metadata?.email || null,
        action: item.action,
        role_id: primaryRole?.id || item.metadata?.roleId || 1,
        role_name: primaryRole?.name || primaryRole?.slug || item.metadata?.role_slug || "admin",
        resource: item.resourceType || "user",
        resource_id: item.resourceId || null,
        status: (item.status || "SUCCESS").toUpperCase(),
        created_at: item.createdAt,
      };
    });

    const columns = {
      tenant_id: "TENANT ID",
      tenant_name: "TENANT NAME",
      user_name: "USER NAME",
      user_email: "USER EMAIL",
      action: "ACTION",
      role_id: "ROLE ID",
      role_name: "ROLE NAME",
      resource: "RESOURCE",
      resource_id: "RESOURCE ID",
      status: "STATUS",
      created_at: "CREATED AT",
    };

    return {
      status: "Success",
      data: {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
        },
        items: mappedItems,
        columns,
      },
    };
  } catch (error) {
    console.error("getPlatformAuditLogsRepo error:", error);
    throw {
      status: error.status || HTTP_INTERNAL_SERVER_ERROR,
      message: error.message || "Failed to get platform activity logs",
    };
  }
};

// ─── 4. Firm-level Activity Logs (Firm Admin) ───────────────────────

export const getFirmAuditLogs = async (context) => {
  const { req } = context;
  const actor = await resolveActor(req);

  try {
    const organizationId = await getOrganizationId(req.headers);

    if (!organizationId) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Super Admin cannot access organization-specific resources.",
      };
    }

    let {
      page,
      size,
      sort,
      action,
      user_id,
      role_id,
      role,
      status,
      resource_type,
      email,
      search,
      from,
      to,
    } = req.query || {};

    page = parseInt(page) || 1;
    size = parseInt(size) || 10;

    const order = sort?.startsWith("-") ? "desc" : "asc";
    const sortField = (sort || "-created_at").replace("-", "");
    const prismaSortField = SORT_FIELD_MAP[sortField] || "createdAt";
    const orderBy =
      prismaSortField === "user.email"
        ? { user: { email: order } }
        : { [prismaSortField]: order };

    const where = {
      organizationId,
      NOT: [
        { user: { roleUsers: { some: { role: { slug: { in: ["super-admin", "superadmin"] } } } } } },
      ],
      ...(action && { action }),
      ...(user_id && { userId: user_id }),
      ...(status && { status }),
      ...(resource_type && { resourceType: resource_type }),
      ...(from || to
        ? {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }
        : {}),
    };

    if (role_id) {
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            roleId: role_id,
            deletedAt: null,
          },
        },
      };
    }

    if (role?.trim()) {
      const roleTerm = role.trim();
      where.user = {
        ...(where.user || {}),
        roleUsers: {
          some: {
            deletedAt: null,
            role: {
              OR: [
                { slug: { contains: roleTerm, mode: "insensitive" } },
                { name: { contains: roleTerm, mode: "insensitive" } },
              ],
            },
          },
        },
      };
    }

    if (email?.trim()) {
      where.user = {
        ...(where.user || {}),
        email: { contains: email.trim(), mode: "insensitive" },
      };
    }

    if (search?.trim()) {
      const searchConditions = buildSearchConditions(search);
      where.OR = searchConditions;
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: USER_WITH_ORG_AND_ROLE_SELECT,
        },
        orderBy,
        skip: (page - 1) * size,
        take: size,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const lastPage = Math.ceil(total / size) || 1;
    const columns = {
      tenant_id: "TENANT ID",
      tenant_name: "TENANT NAME",
      user_name: "USER NAME",
      user_email: "USER EMAIL",
      action: "ACTION",
      role_id: "ROLE ID",
      role_name: "ROLE NAME",
      resource: "RESOURCE",
      resource_id: "RESOURCE ID",
      status: "STATUS",
      created_at: "CREATED AT",
    };

    const mappedItems = items.map((item) => {
      const primaryRole = item.user?.roleUsers?.[0]?.role;
      return {
        tenant_id: item.organizationId || organizationId,
        tenant_name:
          item.user?.organization?.name ||
          actor.currentUser?.organization?.name ||
          null,
        user_name: item.user?.fullName || "User",
        user_email: item.user?.email || item.metadata?.email || null,
        action: item.action,
        role_id: primaryRole?.id || item.metadata?.roleId || null,
        role_name:
          primaryRole?.name ||
          primaryRole?.slug ||
          item.metadata?.role_slug ||
          null,
        resource: item.resourceType,
        resource_id: item.resourceId || null,
        status: (item.status || "SUCCESS").toUpperCase(),
        created_at: item.createdAt,
      };
    });

    return {
      status: "Success",
      data: {
        pagination: {
          current_page: page,
          per_page: size,
          total,
          last_page: lastPage,
        },
        items: mappedItems,
        columns,
      },
    };
  } catch (error) {
    console.error("getFirmAuditLogsRepo error:", error);
    throw {
      status: error.status || HTTP_INTERNAL_SERVER_ERROR,
      message: error.message || "Failed to get firm activity logs",
    };
  }
};

