import {
  validateUpdateDocument,
  validateGetDocumentVersion,
  validateCaseDocumentTreeQuery,
  validateCreateDocumentVersion,
  validateDeleteDocumentVersion,
  validateRestoreDocumentVersion,
} from "../models/documentModel.js";
import { validateParamsUuId } from "../models/generalModel.js";
import * as documentRepository from "../repository/documentRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_BAD_REQUEST } from "../utils/constants.js";
import { createReadStream } from "fs";
import { removeTempFile } from "../utils/fileHelper.js";

export const getAllDocument = async (req, res) => {
  const context = { req, res };
  try {
    const data = await documentRepository.getAllDocument(context);
    return response(context, HTTP_OK, "Document retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting get all document : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
// view document
export const viewDocument = async (req, res) => {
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

    const result = await documentRepository.viewDocument(context, "inline");

    if (result.isExternal) {
      return res.redirect(result.externalUrl);
    }

    res.setHeader(
      "Content-Disposition",
      `inline; filename="${result.filename}"`,
    );
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Length", result.fileSize);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");

    const stream = createReadStream(result.filePath);

    stream.on("error", (err) => {
      console.error("View stream error:", err);
      if (!res.headersSent) {
        return response(
          context,
          HTTP_INTERNAL_SERVER_ERROR,
          "Failed to view document.",
        );
      }
      res.destroy();
    });

    return stream.pipe(res);
  } catch (error) {
    console.log(`Error viewing document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
// view document
export const downloadDocument = async (req, res) => {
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

    const result = await documentRepository.viewDocument(context, "attachment");

    if (result.isExternal) {
      return res.redirect(result.externalUrl);
    }

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Length", result.fileSize);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");

    const stream = createReadStream(result.filePath);

    stream.on("error", (err) => {
      console.error("Download stream error:", err);
      if (!res.headersSent) {
        return response(
          context,
          HTTP_INTERNAL_SERVER_ERROR,
          "Failed to download document.",
        );
      }
      res.destroy();
    });
    return stream.pipe(res);
  } catch (error) {
    console.log(`Error downloading document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await documentRepository.getDocument(context);
    return response(context, HTTP_OK, "Documents retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting get document : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const updateDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error: bodyError } = validateUpdateDocument(context);

    if (paramsError || bodyError) {
      const validationError = paramsError || bodyError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        validationError.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await documentRepository.updateDocument(context);
    return response(context, HTTP_OK, "Document metadata successfully", data);
  } catch (error) {
    console.log(`Error update  document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteDocument = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await documentRepository.deleteDocument(context);
    return response(context, HTTP_OK, "Document moved to archived", data);
  } catch (error) {
    console.log(`Error deleting case document: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const createDocumentVersion = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error: bodyError } = validateCreateDocumentVersion(context);
    if (paramsError || bodyError || !req.file) {
      if (req.file) removeTempFile(req.file);
      const msg = !req.file
        ? "File is required to upload a new version."
        : (paramsError || bodyError).details[0].message.replace(/\\|"/g, "");
      return response(context, HTTP_BAD_REQUEST, msg);
    }
    const data = await documentRepository.createDocumentVersion(context);
    return response(
      context,
      HTTP_OK,
      "New document version created successfully",
      data,
    );
  } catch (error) {
    if (req.file) removeTempFile(req.file);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getDocumentsVersions = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await documentRepository.getDocumentsVersions(context);
    return response(
      context,
      HTTP_OK,
      "Document versions retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting document versions: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getDocumentVersion = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateGetDocumentVersion(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await documentRepository.getDocumentVersion(context);
    return response(
      context,
      HTTP_OK,
      "Document version retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting document version: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteDocumentVersion = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateDeleteDocumentVersion(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }

    const data = await documentRepository.deleteDocumentVersion(context);
    return response(
      context,
      HTTP_OK,
      "Document version deleted successfully.",
      data,
    );
  } catch (error) {
    console.error(`Error deleting document version: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const restoreDocumentVersion = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateRestoreDocumentVersion(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await documentRepository.restoreDocumentVersion(context);
    return response(
      context,
      HTTP_OK,
      "Document version restored successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error restoring document version: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// ===== FOLDER STRUCTURE =====

export const getDocumentTree = async (req, res) => {
  const context = { req, res };
  try {
    const data = await documentRepository.getDocumentTree(context);
    return response(
      context,
      HTTP_OK,
      "Document tree retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting document tree: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getClientDocuments = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await documentRepository.getClientDocuments(context);
    return response(
      context,
      HTTP_OK,
      "Client documents retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting client documents: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getCaseDocumentTree = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsUuId(context);
    const { error } = validateCaseDocumentTreeQuery(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await documentRepository.getCaseDocumentTree(context);
    return response(
      context,
      HTTP_OK,
      "Case document tree retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting case document tree: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// ===== TRASH SYSTEM =====

export const restoreFromTrash = async (req, res) => {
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

    const data = await documentRepository.restoreFromTrash(context);
    return response(context, HTTP_OK, "Item restored successfully", data);
  } catch (error) {
    console.log(`Error restoring from trash: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteFromTrash = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await documentRepository.deleteFromTrash(context);
    return response(context, HTTP_OK, "Item permanently deleted", data);
  } catch (error) {
    console.log(`Error deleting from trash: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const clearTrash = async (req, res) => {
  const context = { req, res };
  try {
    const data = await documentRepository.clearTrash(context);
    return response(context, HTTP_OK, "Trash cleared successfully", data);
  } catch (error) {
    console.log(`Error clearing trash: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
