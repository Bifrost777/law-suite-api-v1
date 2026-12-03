import prisma from "../config/prismaClient.js";
import bcrypt from "bcrypt";
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
} from "../utils/constants.js";
import { getRole, getUserId } from "../utils/helper.js";

/*
 * create super admin
 */

export const createSuperAdminRepo = async (context) => {
  const {
    full_name,
    phone,
    email,
    user_name,
    password,
    address,
    city,
    district,
    state,
    country,
    pin_code,
  } = context.req.body;
  const authRole = await getRole(context.req.headers);
  try {
    if (authRole !== "super-admin") {
      throw {
        status: HTTP_FORBIDDEN,
        message: "Only super admins can create new super admin accounts.",
      };
    }
    const superAdminRole = await prisma.role.findUnique({
      where: { name: "super-admin" },
    });

    if (!superAdminRole) {
      throw {
        status: HTTP_NOT_FOUND,
        message: "Role super-admin does not exist.",
      };
    }

    const normalizedEmail = email.toLowerCase();

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone }, { userName: user_name }],
      },
    });

    if (existingUser) {
      if (existingUser.email === normalizedEmail) {
        throw { status: HTTP_CONFLICT, message: "Email already exists." };
      }
      if (existingUser.phone === phone) {
        throw { status: HTTP_CONFLICT, message: "Phone already exists." };
      }
      if (existingUser.userName === user_name) {
        throw { status: HTTP_CONFLICT, message: "Username already exists." };
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        fullName: full_name,
        phone,
        email: normalizedEmail,
        userName: user_name,
        password: hashedPassword,
        roleId: superAdminRole.id,
        address: address || null,
        city: city || null,
        district: district || null,
        state: state || null,
        country: country || null,
        pinCode: pin_code || null,
        status: "active",
        emailVerified: true,
        phoneVerified: true,
      },
      include: {
        role: true,
      },
    });

    return {
      id: user.id,
      full_name: user.fullName,
      user_name: user.userName,
      email: user.email,
      phone: user.phone,
      role: user.role?.name,
      status: user.status,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    };
  } catch (error) {
    console.error(error);
    throw error;
  }
};

/**
 * get super admins
 */
export const getSuperAdminsRepo = async (context) => {
  const { sort } = context.req.query;
  const page = parseInt(context.req.query.page, 10) || 1;
  const size = parseInt(context.req.query.size, 10) || 10;
  try {
    const skip = (page - 1) * size;

    // ✅ Allowed sort fields
    const sortFieldMap = {
      email: "email",
      mobile: "phone",
      username: "userName",
      created_at: "createdAt",
      updated_at: "updatedAt",
    };

    let orderBy = { createdAt: "desc" };
    if (sort) {
      const order = sort.startsWith("-") ? "desc" : "asc";
      const field = sort.replace("-", "");
      const prismaField = sortFieldMap[field];

      if (!prismaField) {
        throw {
          status: HTTP_BAD_REQUEST,
          message: `Invalid sort field: ${field}`,
        };
      }

      orderBy = {
        [prismaField]: order,
      };
    }

    // ✅ Count only super admins
    const totalSuperAdmins = await prisma.user.count({
      where: {
        role: { name: "super-admin" },
      },
    });
    const lastPage = Math.ceil(totalSuperAdmins / size);

    // ✅ Fetch super admins
    const superAdmins = await prisma.user.findMany({
      where: {
        role: { name: "super-admin" },
      },
      include: {
        role: true,
      },
      skip,
      take: size,
      orderBy,
    });

    // ✅ Columns (no company fields here)
    const columns = {
      id: "ID",
      full_name: "FULL NAME",
      username: "USERNAME",
      email: "EMAIL",
      phone: "PHONE",
      state: "STATE",
      country: "COUNTRY",
      district: "DISTRICT",
      city: "CITY",
      address: "ADDRESS",
      email_verified: "EMAIL VERIFIED",
      phone_verified: "PHONE VERIFIED",
      role: "ROLE",
      created_at: "CREATED AT",
      updated_at: "UPDATED AT",
    };

    // ✅ Empty response
    if (!superAdmins || totalSuperAdmins === 0) {
      return {
        pagination: {
          current_page: page,
          per_page: size,
          total: 0,
          last_page: 1,
          next_page_url: null,
          prev_page_url: null,
        },
        items: [],
        columns,
      };
    }

    // ✅ Transform
    const transformed = superAdmins.map((user) => ({
      id: user?.id,
      full_name: user?.fullName,
      username: user?.userName,
      email: user?.email,
      phone: user?.phone,
      state: user?.state,
      country: user?.country,
      district: user?.district,
      city: user?.city,
      address: user?.address,
      email_verified: user?.emailVerified,
      phone_verified: user?.phoneVerified,
      role: user?.role?.name,
      created_at: user?.createdAt,
      updated_at: user?.updatedAt ?? null,
    }));

    return {
      pagination: {
        current_page: page,
        per_page: size,
        total: totalSuperAdmins,
        last_page: lastPage,
        next_page_url:
          page < lastPage ? `?page=${page + 1}&size=${size}` : null,
        prev_page_url: page > 1 ? `?page=${page - 1}&size=${size}` : null,
      },
      items: transformed,
      columns,
    };
  } catch (error) {
    console.log(error);
    throw error;
  }
};

/**
 * get super admin by id ( uuid )
 */

export const getSuperAdminRepo = async (context) => {
  const { id } = context.req.params;

  try {
    const superAdmin = await prisma.user.findUnique({
      where: { id: id },
      include: {
        role: true,
      },
    });
    if (!superAdmin) {
      throw { status: HTTP_NOT_FOUND, message: "Super admin not found." };
    }
    const formattedResponse = {
      id: superAdmin.id,
      full_name: superAdmin.fullName,
      user_name: superAdmin.userName,
      email: superAdmin.email,
      phone: superAdmin.phone,
      address: superAdmin.address,
      city: superAdmin.city,
      district: superAdmin.district,
      role: superAdmin.role?.name,
      state: superAdmin.state,
      country: superAdmin.country,
      pin_code: superAdmin.pinCode,
      created_at: superAdmin.createdAt,
      updated_at: superAdmin.updatedAt,
    };
    return formattedResponse;
  } catch (error) {
    console.log(error);
    throw error;
  }
};

/**
 * update super admin
 */

export const updateSuperAdminRepo = async (context) => {
  const { id } = context.req.params;
  const {
    full_name,
    phone,
    email,
    user_name,
    address,
    city,
    district,
    state,
    country,
    pin_code,
  } = context.req.body;

  try {
    const superAdmin = await prisma.user.findUnique({
      where: { id: id },
      include: {
        role: true,
      },
    });
    if (!superAdmin) {
      throw { status: HTTP_NOT_FOUND, message: "Super admin not found." };
    }
    const updateData = {};

    if (full_name !== undefined) updateData.fullName = full_name;
    if (phone !== undefined) updateData.phone = phone;
    if (email !== undefined) updateData.email = email.toLowerCase();
    if (user_name !== undefined) updateData.userName = user_name.toLowerCase();
    if (address !== undefined) updateData.address = address || null;
    if (city !== undefined) updateData.city = city || null;
    if (district !== undefined) updateData.district = district || null;
    if (state !== undefined) updateData.state = state || null;
    if (country !== undefined) updateData.country = country || null;
    if (pin_code !== undefined) updateData.pinCode = pin_code || null;

    const updatedSuperAdmin = await prisma.user.update({
      where: { id },
      data: updateData,
    });
    return {
      id: updatedSuperAdmin.id,
      full_name: updatedSuperAdmin.fullName,
      user_name: updatedSuperAdmin.userName,
      email: updatedSuperAdmin.email,
      phone: updatedSuperAdmin.phone,
      address: updatedSuperAdmin.address,
      city: updatedSuperAdmin.city,
      district: updatedSuperAdmin.district,
      state: updatedSuperAdmin.state,
      country: updatedSuperAdmin.country,
      pin_code: updatedSuperAdmin.pinCode,
      created_at: updatedSuperAdmin.createdAt,
      updated_at: updatedSuperAdmin.updatedAt,
    };
  } catch (error) {
    console.log(error);
    throw error;
  }
};

/**
 * delete super admin
 */

export const deleteSuperAdminRepo = async (context) => {
  const { id } = context.req.params;
  const userId = await getUserId(context.req.headers);
  try {
    // get data
    const superAdmin = await prisma.user.findUnique({
      where: { id: id },
    });

    if (!superAdmin) {
      throw { status: HTTP_NOT_FOUND, message: "Super admin not found." };
    }

    if (userId == id) {
      throw {
        status: HTTP_FORBIDDEN,
        message: "You are not allowed to delete your own super admin account.",
      };
    }

    const deletedSuperAdmin = await prisma.user.delete({
      where: { id: id },
    });

    // prevent deleting last super admin
    const count = await prisma.user.count({
      where: { role: { name: "super-admin" } },
    });

    if (count === 1) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Cannot delete the last super admin.",
      };
    }

    return {
      id: deletedSuperAdmin.id,
      full_name: deletedSuperAdmin.fullName,
      user_name: deletedSuperAdmin.userName,
      email: deletedSuperAdmin.email,
      phone: deletedSuperAdmin.phone,
      address: deletedSuperAdmin.address,
      role: deletedSuperAdmin.role?.name,
      city: deletedSuperAdmin.city,
      district: deletedSuperAdmin.district,
      state: deletedSuperAdmin.state,
      country: deletedSuperAdmin.country,
      pin_code: deletedSuperAdmin.pinCode,
      created_at: deletedSuperAdmin.createdAt,
      updated_at: deletedSuperAdmin.updatedAt,
    };
  } catch (error) {
    console.log(error);
    throw error;
  }
};
