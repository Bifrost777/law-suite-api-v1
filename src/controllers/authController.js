import {
  validateGetToken,
  validateInitiateAuthCheck,
  validateInitiateOtpLogin,
  validateOtpLogin,
  validateInitiateForgotPassword,
  validateForgotPassword,
  validateVerifyForgotPasswordOtp,
  validateInitiateEmailVerification,
  validateVerifyEmailOtp,
} from "../models/authModel.js";
import * as authRepository from "../repository/authRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { validateParamsUuId } from "../models/generalModel.js";
export const getToken = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetToken(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.getToken(context);
    return response(context, HTTP_CREATED, "Login Successful.", data);
  } catch (error) {
    console.log(`Login failed: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const revokeToken = async (req, res) => {
  const context = { req, res };
  try {
    const data = await authRepository.revokeToken(context);
    return response(context, HTTP_OK, "Logged out successfully", data);
  } catch (error) {
    console.log(`Logout error: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const refresh = async (req, res) => {
  const context = { req, res };
  try {
    const data = await authRepository.refresh(context);
    return response(context, HTTP_OK, "Token refreshed successfully", data);
  } catch (error) {
    console.log("Error refresh token", error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const initiateAuthCheck = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateInitiateAuthCheck(context);

    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.initiateAuthCheck(context);

    let responseTxt =
      data?.status === "new" ? "User not found." : "Already a user.";

    return response(context, HTTP_OK, responseTxt, data);
  } catch (error) {
    console.log("Error email verify admin", error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const initiateOtpLogin = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateInitiateOtpLogin(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    let responseTxt = req.body?.identifier?.includes("@")
      ? "OTP has been sent to your registered Email."
      : "OTP has been sent to your whatsapp number.";

    const data = await authRepository.initiateOtpLogin(context);
    return response(context, HTTP_OK, responseTxt, data);
  } catch (error) {
    console.log("Error initiate otp login", error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const otpLogin = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateOtpLogin(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.otpLogin(context);
    return response(context, HTTP_OK, "Logged in successfully", data);
  } catch (error) {
    console.log("Error otp login", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const initiateForgotPassword = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInitiateForgotPassword(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const responseTxt = req.body?.identifier?.includes("@")
      ? "OTP has been sent to your registered Email."
      : "OTP has been sent to your whatsapp number.";

    const data = await authRepository.initiateForgotPassword(context);
    return response(context, HTTP_CREATED, responseTxt, data);
  } catch (error) {
    console.log("Error initiate forgot password", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};
export const resendForgotPasswordOtp = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInitiateForgotPassword(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\|"/g, "")}`,
      );
    }
    const responseTxt = req.body?.identifier?.includes("@")
      ? "OTP has been resent to your registered Email."
      : "OTP has been resent to your WhatsApp number.";
    const data = await authRepository.resendForgotPasswordOtp(context);
    return response(context, HTTP_OK, responseTxt, data);
  } catch (error) {
    console.log("Error resend forgot password OTP", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const verifyForgotPasswordOtp = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateVerifyForgotPasswordOtp(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.verifyForgotPasswordOtp(context);
    return response(context, HTTP_OK, "OTP verified successfully", data);
  } catch (error) {
    console.log("Error verify forgot password otp", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const forgotPassword = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateForgotPassword(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
  
    const data = await authRepository.forgotPassword(context);
    return response(context, HTTP_OK, "Password reset successfully", data);
  } catch (error) {
    console.log("Error initiate forgot password", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const getPermissions = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateParamsUuId(context);

    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.getPermissions(context);
    return response(
      context,
      HTTP_OK,
      "User permissions retrieved Successful.",
      data,
    );
  } catch (error) {
    console.log("User permissions retrival Error:", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const initiateEmailVerification = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInitiateEmailVerification(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.initiateEmailVerification(context);
    return response(
      context,
      HTTP_OK,
      "OTP has been sent to your email address.",
      data,
    );
  } catch (error) {
    console.log("Error initiate email verification", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const resendEmailVerificationOtp = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateInitiateEmailVerification(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.resendEmailVerificationOtp(context);
    return response(
      context,
      HTTP_OK,
      "OTP has been resent to your email address.",
      data,
    );
  } catch (error) {
    console.log("Error resend email verification OTP", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};

export const verifyEmailOtp = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateVerifyEmailOtp(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await authRepository.verifyEmailOtp(context);
    return response(context, HTTP_OK, "Email verified successfully.", data);
  } catch (error) {
    console.log("Error verify email OTP", error);
    const isError = errorResponse(error, context);
    if (isError) return;
  }
};
