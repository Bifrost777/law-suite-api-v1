import {
  validateCreateCase,
  validateUpdateCase,
  validateCreateDocument,
  validateUpdateDocument,
  validateCreateHearing,
  validateUpdateHearing,
  validateCreateCaseNote,
  validateGetCaseDocument,
  validateDeleteCaseDocument,
  validateGetDocumentVersions,
  validateGetDocumentVersion,
  validateRestoreDocumentVersion,
  validateCreateCaseHistory,
  validateGetCaseDocuments,
  validateGetCaseTasks,
  validateGetCaseTask,
  validateUpdateCaseStatus,
  validateUpdateCaseHearing,
  validateAddCaseMembers,
  validateGetCaseReport,
} from "../models/caseModel.js";
import * as caseRepository from "../repository/caseRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_CREATED, HTTP_BAD_REQUEST } from "../utils/constants.js";
import { createReadStream } from "fs";
import { removeTempFile } from "../utils/fileHelper.js";
import { validateParamsUuId } from "../models/generalModel.js";
import {
  validateCreateMilestone,
  validateUpdateMilestone,
  validateReorderMilestones,
  validateMilestoneParams,
  validateMilestoneIdParam,
  validateGetMilestonesQuery,
} from "../models/caseMilestoneModel.js";

//Create a case
export const createCase = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateCase(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.createCase(context);
    return response(context, HTTP_CREATED, "Case created successfully.", data);
  } catch (e) {
    console.log("Error creating case:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
//To get a cases
export const getCases = async (req, res) => {
  const context = { req, res };
  try {
    const data = await caseRepository.getCases(context);
    return response(context, HTTP_OK, "Cases retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting cases:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};
// get case by id
export const getCase = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCase(context);
    return response(context, HTTP_OK, "Case retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting case: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
//update case by id
export const updateCase = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateCase(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await caseRepository.updateCase(context);
    return response(context, HTTP_OK, "Case updated successfully", data);
  } catch (error) {
    console.log(`Error updating case: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateCaseStatus = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateCaseStatus(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        validationError.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await caseRepository.updateCaseStatus(context);
    return response(context, HTTP_OK, "Case status updated successfully", data);
  } catch (error) {
    console.log(`Error updating case status: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
//delete Case
export const deleteCase = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await caseRepository.deleteCase(context);
    return response(context, HTTP_OK, "Case deleted successfully", data);
  } catch (error) {
    console.log(`Error deleting case: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// Case members
export const addCaseMembers = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error: bodyError } = validateAddCaseMembers(context);
    if (paramsError || bodyError) {
      const err = paramsError || bodyError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        err.details[0].message.replace(/\|"/g, ""),
      );
    }
    const data = await caseRepository.addCaseMembers(context);
    return response(
      context,
      HTTP_CREATED,
      "Case member added successfully",
      data,
    );
  } catch (error) {
    console.log(`Error adding case member: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseMembers = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseMembers(context);
    return response(
      context,
      HTTP_OK,
      "Case members retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting case members: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseMemberById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseMemberByIdRepo(context);
    return response(
      context,
      HTTP_OK,
      "Case member details retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting case member: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteCaseMember = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.removeCaseMemberRepo(context);
    return response(context, HTTP_OK, "Case member removed successfully", data);
  } catch (error) {
    console.log(`Error removing case member: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// CASE DOCUMENTS
export const addCaseDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateDocument(context);
    if (error) {
      if (req.file) removeTempFile(req.file);

      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    if (!req.file) {
      throw {
        status: HTTP_BAD_REQUEST,
        message: "Document file is required.",
      };
    }
    const data = await caseRepository.createCaseDocument(context);
    return response(context, HTTP_CREATED, "Document added successfully", data);
  } catch (error) {
    removeTempFile(req.file);
    console.log(`Error adding case document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const addCaseHearing = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateHearing(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.createCaseHearing(context);
    return response(
      context,
      HTTP_CREATED,
      "Hearing scheduled successfully",
      data,
    );
  } catch (error) {
    console.log(`Error adding case hearing: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseHearings = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseHearings(context);
    return response(
      context,
      HTTP_OK,
      "Case hearings retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting case hearings: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseHearingById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseHearingById(context);
    return response(context, HTTP_OK, "Hearing retrieved successfully.", data);
  } catch (error) {
    console.log(`Error getting case hearing: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateCaseHearing = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateUpdateCaseHearing(context);
    const { error } = validateUpdateHearing(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await caseRepository.updateCaseHearing(context);
    return response(context, HTTP_OK, "Hearing updated successfully.", data);
  } catch (error) {
    console.log(`Error updating case hearing: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteCaseHearing = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.deleteCaseHearing(context);
    return response(context, HTTP_OK, "Hearing deleted successfully.", data);
  } catch (error) {
    console.log(`Error deleting case hearing: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseDocuments = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetCaseDocuments(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseDocuments(context);
    return response(context, HTTP_OK, "Documents retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting case documents: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getCaseTasks = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetCaseTasks(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseTasks(context);
    return response(context, HTTP_OK, "Tasks retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting case tasks: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getCaseTask = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetCaseTask(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseTask(context);
    return response(
      context,
      HTTP_OK,
      " case Tasks retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting case tasks: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// ===== VERSION MANAGEMENT =====

export const getDocumentVersions = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetDocumentVersions(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getDocumentVersions(context);
    return response(
      context,
      HTTP_OK,
      "Document versions retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting document versions: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// ===== CASE NOTES / INTERNAL COMMENTS =====

export const createCaseNote = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsUuId(context);
    const { error } = validateCreateCaseNote(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await caseRepository.createCaseNote(context);
    return response(context, HTTP_CREATED, "Note added successfully", data);
  } catch (error) {
    console.log(`Error adding case note: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseNotes = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await caseRepository.getCaseNotes(context);
    return response(context, HTTP_OK, "Notes retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting case notes: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
// ===== CASE HISTORY =====
export const getCaseHistory = async (req, res) => {
  const context = { req, res };
  console.log(`test${context.req.params.id}`);
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseHistory(context);
    return response(
      context,
      HTTP_OK,
      "Case history retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case history:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

export const getCaseHistorySummary = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseHistorySummary(context);
    return response(
      context,
      HTTP_OK,
      "Case history summary retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case history summary:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

export const getCaseStatusHistory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseStatusHistory(context);
    return response(
      context,
      HTTP_OK,
      "Case status history retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case status history:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

export const getCaseTimeEntries = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseTimeEntries(context);
    return response(
      context,
      HTTP_OK,
      "Case time entries retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case time entries:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

/* =========================================================
   Case Milestones
   ========================================================= */

// Get single case milestone by ID
export const getCaseMilestoneById = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.getCaseMilestoneById(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case milestone by ID:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Get case milestones
export const getCaseMilestones = async (req, res) => {
  const context = { req, res };
  try {
    const { paramsError } = validateParamsUuId(context);
    const { error } = validateGetMilestonesQuery(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await caseRepository.getCaseMilestones(context);
    return response(
      context,
      HTTP_OK,
      "Case milestones retrieved successfully.",
      data,
    );
  } catch (e) {
    console.log("Error getting case milestones:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Create case milestone
export const createCaseMilestone = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneParams(context);
    const { error } = validateCreateMilestone(context);

    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await caseRepository.createCaseMilestone(context);
    return response(
      context,
      HTTP_CREATED,
      "Case milestone created successfully.",
      data,
    );
  } catch (e) {
    console.log("Error creating case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Update case milestone
export const updateCaseMilestone = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const { error } = validateUpdateMilestone(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.updateCaseMilestone(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone updated successfully.",
      data,
    );
  } catch (e) {
    console.log("Error updating case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Delete case milestone
export const deleteCaseMilestone = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.deleteCaseMilestone(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone deleted successfully.",
      data,
    );
  } catch (e) {
    console.log("Error deleting case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Complete case milestone
export const completeCaseMilestone = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.completeCaseMilestone(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone completed successfully.",
      data,
    );
  } catch (e) {
    console.log("Error completing case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Reopen case milestone
export const reopenCaseMilestone = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.reopenCaseMilestone(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone reopened successfully.",
      data,
    );
  } catch (e) {
    console.log("Error reopening case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Reorder single case milestone
export const reorderCaseMilestones = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateMilestoneIdParam(context);
    if (paramsError)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );

    const { error } = validateReorderMilestones(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await caseRepository.reorderCaseMilestones(context);
    return response(
      context,
      HTTP_OK,
      "Case milestone reordered successfully.",
      data,
    );
  } catch (e) {
    console.log("Error reordering case milestone:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};

// Get comprehensive case report
export const getCaseReport = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    if (paramsError) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${paramsError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const { error: queryError } = validateGetCaseReport(context);
    if (queryError) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${queryError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await caseRepository.getCaseReport(context);
    return response(context, HTTP_OK, "Case report retrieved successfully.", data);
  } catch (e) {
    console.log("Error getting case report:", e.message);
    const isErrorResponse = errorResponse(e, context);
    if (isErrorResponse) return;
  }
};


