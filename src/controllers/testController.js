import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_OK } from "../utils/constants.js";
import { errorResponse, response } from "../transformers/index.js";
import { validateParamsUuId } from "../models/generalModel.js";

import * as testRepository from "../repository/testRepository.js";

export const testForceExpireDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await testRepository.testForceExpireDocument(context);
    return response(
      context,
      HTTP_OK,
      "Document expiresAt set to past date successfully",
      data,
    );
  } catch (error) {
    console.log(`Error updating document expiration: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const testSetSubscriptionExpiring = async (req, res) => {
  const context = { req, res };
  try {
    const data = await testRepository.testSetSubscriptionExpiring(context);
    return response(
      context,
      HTTP_OK,
      "Subscription end date set to 2 days from now successfully",
      data,
    );
  } catch (error) {
    console.log(`Error setting subscription expiring date: ${error.message || error}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const testTriggerHearingReminder = async (req, res) => {
  const context = { req, res };
  try {
    const data = await testRepository.testTriggerHearingReminder(context);
    return response(
      context,
      HTTP_OK,
      "Hearing reminder test triggered successfully",
      data,
    );
  } catch (error) {
    console.log(`Error triggering hearing reminder test: ${error.message || error}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
