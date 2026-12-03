import axios from "axios";

import dotenv from "dotenv";
dotenv.config({ path: `.env.${process.env.NODE_ENV || "development"}` });
import {
  HTTP_FORBIDDEN,
  HTTP_UNAUTHORIZED,
  HTTP_INTERNAL_SERVER_ERROR,
  ENV_DEV,
} from "../utils/constants.js";
import { response } from "../transformers/index.js";
import { getUserId } from "../utils/helper.js";

const envFile = `.env.${process.env.NODE_ENV || ENV_DEV}`;
dotenv.config({ path: envFile });

const PERMISSION_API_URL = process.env.USER_PERMISSIONS_ENDPOINT;

export const authorizeUserPermissions = (requiredPermission) => {
  return async (req, res, next) => {
    const context = { req, res };

    try {
      const token = req.headers["authorization"]?.split(" ")[1];

      if (!token) {
        return response(context, HTTP_UNAUTHORIZED, "Token missing");
      }
      const userId = await getUserId(req.headers);
      const { data: apiResponse } = await axios.get(
        `${PERMISSION_API_URL}/${userId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (apiResponse.status !== "Success") {
        return response(
          context,
          HTTP_INTERNAL_SERVER_ERROR,
          "Permission service failed",
        );
      }

      const userPermissions = apiResponse.data?.[0]?.permissions || [];
      req.userPermissions = userPermissions;

      if (!userPermissions.includes(requiredPermission)) {
        return response(context, HTTP_FORBIDDEN, "You don’t have permission");
      }

      return next();
    } catch (err) {
      console.log("Auth error:", err?.message);
      return response(context, HTTP_UNAUTHORIZED, "Unauthorized access");
    }
  };
};

export const authorizeAnyUserPermission = (...requiredPermissions) => {
  const permissionsList = requiredPermissions.flat();
  return async (req, res, next) => {
    const context = { req, res };

    try {
      const token = req.headers["authorization"]?.split(" ")[1];

      if (!token) {
        return response(context, HTTP_UNAUTHORIZED, "Token missing");
      }
      const userId = await getUserId(req.headers);
      const { data: apiResponse } = await axios.get(
        `${PERMISSION_API_URL}/${userId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (apiResponse.status !== "Success") {
        return response(
          context,
          HTTP_INTERNAL_SERVER_ERROR,
          "Permission service failed",
        );
      }

      const userPermissions = apiResponse.data?.[0]?.permissions || [];
      req.userPermissions = userPermissions;

      const hasPermission = permissionsList.some((perm) =>
        userPermissions.includes(perm),
      );

      if (!hasPermission) {
        return response(context, HTTP_FORBIDDEN, "You don’t have permission");
      }

      return next();
    } catch (err) {
      console.log("Auth error:", err?.message);
      return response(context, HTTP_UNAUTHORIZED, "Unauthorized access");
    }
  };
};

