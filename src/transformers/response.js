import {
  HTTP_OK,
  HTTP_CREATED,
  HTTP_ACCEPTED,
  HTTP_INTERNAL_SERVER_ERROR,
} from "../utils/constants.js";

/**
 * @param {Object} res
 * @param {number} code
 * @param {string} message
 * @param {Object} [data]
 * @returns {Object}
 */
const response = (context, code, message, data) => {
  const { res } = context;
  try {
    const responseData = data || "";

    const isSuccess = code >= HTTP_OK && code < HTTP_ACCEPTED;

    const transformedResponse = {
      status: isSuccess ? "Success" : "Failure",
      meta: {
        code: code,
        details: message,
        timestamp: new Date().toISOString(),
      },
      data: responseData,
    };

    if (transformedResponse.response && transformedResponse.response.status) {
      delete transformedResponse.response.status;
    }

    return res
      .status(code === HTTP_CREATED ? HTTP_OK : code)
      .json(transformedResponse);
  } catch (error) {
    console.log(error);
    return res.status(HTTP_INTERNAL_SERVER_ERROR).json({
      status: "Failure",
      meta: {
        code: HTTP_INTERNAL_SERVER_ERROR,
        details: "Internal Server Error",
        timestamp: new Date().toISOString(),
      },
      data: "An unexpected error occurred.",
    });
  }
};

export default response;
