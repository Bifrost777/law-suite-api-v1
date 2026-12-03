import {
  HTTP_INTERNAL_SERVER_ERROR,
  HTTP_BAD_REQUEST,
  HTTP_UNAUTHORIZED,
  HTTP_NOT_FOUND,
  HTTP_CONFLICT,
} from "../utils/constants.js";
import { response } from "../transformers/index.js";

/**
 * @param {Object} err
 * @param {Object} method
 * @param {Object} module
 * @param {Object} path
 * @param {Object} context
 */

const errorResponse = async (err, context) => {
  if (err.message == "Invalid grant") {
    return response(context, HTTP_UNAUTHORIZED, err.message);
  }
  if (err.status == 404) {
    return response(context, HTTP_NOT_FOUND, err.message);
  }
  if (err.status == 400) {
    return response(context, HTTP_BAD_REQUEST, err.message);
  }
  if (err.status == 401) {
    return response(context, HTTP_UNAUTHORIZED, err.message);
  }
  if (err.status == 403) {
    return response(context, HTTP_UNAUTHORIZED, err.message);
  }
  if (err.status == 409) {
    return response(context, HTTP_CONFLICT, err.message);
  }
  response(context, HTTP_INTERNAL_SERVER_ERROR, err?.message);
};

export default errorResponse;
