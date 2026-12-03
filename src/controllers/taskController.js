import { validateParamsUuId } from "../models/generalModel.js";
import {
  validateCreateTask,
  validateCreateTaskNote,
  validateDeleteTaskNote,
  validateUpdateTask,
  validateUpdateTaskNote,
  validateCreateNoteComment,
  validateCreateTaskActivity,
  validateUpdateTaskActivity,
  validateDeleteTaskActivity,
  validateCreateTaskCategory,
  validateUpdateTaskCategory,
  validateCreateTaskChecklist,
  validateUpdateTaskChecklist,
  validateReorderTaskChecklist,
  validateCreateTaskTimeEntry,
  validateUpdateTaskTimeEntry,
  validateUpdateTaskNoteComment,
  validateCreateTaskNoteComment,
} from "../models/taskModel.js";
import * as taskRepository from "../repository/taskRepository.js";
import { errorResponse, response } from "../transformers/index.js";
import { HTTP_OK, HTTP_CREATED, HTTP_BAD_REQUEST } from "../utils/constants.js";
import { removeTempFile } from "../utils/fileHelper.js";

export const createTask = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateTask(context);
    if (error) {
      if (req.file) removeTempFile(req.file);
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.createTask(context);
    return response(context, HTTP_CREATED, "Task created successfully", data);
  } catch (error) {
    removeTempFile(req.file);
    console.log(`Error creating task: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTasks = async (req, res) => {
  const context = { req, res };
  try {
    const data = await taskRepository.getTasks(context);
    return response(context, HTTP_OK, "Tasks retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting tasks: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTask = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTask(context);
    return response(context, HTTP_OK, "Task retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting task: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateTask = async (req, res) => {
  const context = { req, res };
  try {
    const { error: errorParams } = validateParamsUuId(context);
    const { error } = validateUpdateTask(context);
    if (error || errorParams) {
      if (req.file) removeTempFile(req.file);
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.updateTask(context);
    return response(context, HTTP_OK, "Task updated successfully", data);
  } catch (error) {
    if (req.file) removeTempFile(req.file);
    console.log(`Error updating task: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteTask = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.deleteTask(context);
    return response(context, HTTP_OK, "Task deleted successfully", data);
  } catch (error) {
    console.log(`Error deleting task: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

//-- task category
export const createTaskCategory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateTaskCategory(context);
    if (error) {
      return response(
        context,
        HTTP_BAD_REQUEST,
        error.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await taskRepository.createTaskCategory(context);
    return response(
      context,
      HTTP_CREATED,
      "Task category created successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error creating task category: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskCategories = async (req, res) => {
  const context = { req, res };
  try {
    const data = await taskRepository.getTaskCategories(context);
    return response(
      context,
      HTTP_OK,
      "Task categories retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting task categories: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskCategory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskCategory(context);
    return response(
      context,
      HTTP_OK,
      "Task category retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting task category: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const updateTaskCategory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateTaskCategory(context);
    const { error: errorParams } = validateParamsUuId(context);
    if (error || errorParams) {
      const validationError = error || errorParams;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.updateTaskCategory(context);
    return response(
      context,
      HTTP_OK,
      "Task category updated successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error updating task category: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteTaskCategory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.deleteTaskCategory(context);
    return response(
      context,
      HTTP_OK,
      "Task category deleted successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error deleting task category: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

//--- Task Activity
export const createTaskActivity = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateCreateTaskActivity(context);
    if (error || paramsError) {
      if (req.files?.length) {
        req.files.forEach((file) => removeTempFile(file));
      }
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.createTaskActivity(context);
    return response(
      context,
      HTTP_CREATED,
      "Task activity created successfully",
      data,
    );
  } catch (error) {
    if (req.files?.length) {
      req.files.forEach((file) => removeTempFile(file));
    }
    console.log(`Error creating task activity: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskActivity = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskActivity(context);
    return response(
      context,
      HTTP_OK,
      "Task activity retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting task activity: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const updateTaskActivity = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateUpdateTaskActivity(context);
    if (error || paramsError) {
      if (req.files?.length) {
        req.files.forEach((file) => removeTempFile(file));
      }
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await taskRepository.updateTaskActivity(context);
    return response(
      context,
      HTTP_OK,
      "Task activity updated successfully",
      data,
    );
  } catch (error) {
    if (req.files?.length) {
      req.files.forEach((file) => removeTempFile(file));
    }
    console.log(`Error updating task activity: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteTaskActivity = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateDeleteTaskActivity(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.deleteTaskActivity(context);
    return response(
      context,
      HTTP_OK,
      "Task activity deleted successfully",
      data,
    );
  } catch (error) {
    console.log(`Error deleting task activity: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// --- Task Notes
export const createTaskNote = async (req, res) => {
  const context = { req, res };

  try {
    const { error } = validateCreateTaskNote(context);
    const { error: paramsError } = validateParamsUuId(context);

    if (error || paramsError) {
      if (req.files?.length) {
        req.files.forEach(removeTempFile);
      }
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await taskRepository.createTaskNote(context);
    return response(
      context,
      HTTP_CREATED,
      "Task note created successfully.",
      data,
    );
  } catch (error) {
    if (req.files?.length) {
      req.files.forEach(removeTempFile);
    }
    console.log("Error creating task note:", error);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskNotes = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await taskRepository.getTaskNotes(context);
    return response(
      context,
      HTTP_OK,
      "Task notes retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting TaskNotes : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskNote = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await taskRepository.getTaskNote(context);
    return response(context, HTTP_OK, "Task note retrieved successfully", data);
  } catch (error) {
    console.log(`Error getting TaskNote : ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateTaskNote = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateTaskNote(context);
    const { error: paramsError } = validateParamsUuId(context);
    if (error || paramsError) {
      req.files?.forEach(removeTempFile);
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await taskRepository.updateTaskNote(context);
    return response(context, HTTP_OK, "Task note updated successfully", data);
  } catch (error) {
    req.files?.forEach(removeTempFile);
    console.log(error);
    if (errorResponse(error, context)) return;
  }
};
export const deleteTaskNote = async (req, res) => {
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
    const data = await taskRepository.deleteTaskNote(context);
    return response(context, HTTP_OK, "Task note deleted successfully", data);
  } catch (error) {
    console.log(`Error deleting task note: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const getTaskNoteComments = async (req, res) => {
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
    const data = await taskRepository.getTaskNoteComments(context);
    return response(
      context,
      HTTP_OK,
      "Task notes comments retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting  task note comments : ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const createTaskNoteComment = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateCreateTaskNoteComment(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        validationError.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await taskRepository.createTaskNoteComment(context);
    return response(
      context,
      HTTP_CREATED,
      "Task note comment created successfully",
      data,
    );
  } catch (error) {
    console.log(`Error creating task note comment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const getTaskNoteCommentById = async (req, res) => {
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
    const data = await taskRepository.getTaskNoteCommentById(context);
    return response(
      context,
      HTTP_OK,
      "Task note comment retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting task note comment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const updateTaskNoteComment = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateUpdateTaskNoteComment(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        validationError.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await taskRepository.updateTaskNoteComment(context);
    return response(
      context,
      HTTP_OK,
      "Task note comment updated successfully",
      data,
    );
  } catch (error) {
    console.log(`Error updating task note comment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const deleteTaskNoteComment = async (req, res) => {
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
    const data = await taskRepository.deleteTaskNoteComment(context);
    return response(
      context,
      HTTP_OK,
      "Task note comment deleted successfully",
      data,
    );
  } catch (error) {
    console.log(`Error deleting task note comment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const getTaskNoteAttachments = async (req, res) => {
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
    const data = await taskRepository.getTaskNoteAttachments(context);
    return response(
      context,
      HTTP_OK,
      "Task note attachments retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting task note attachments: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const getTaskNoteAttachmentById = async (req, res) => {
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
    const data = await taskRepository.getTaskNoteAttachmentById(context);
    return response(
      context,
      HTTP_OK,
      "Task note attachment retrieved successfully",
      data,
    );
  } catch (error) {
    console.log(`Error getting task note attachment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const createTaskNoteAttachments = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    if (paramsError) {
      if (req.files) req.files.forEach((file) => removeTempFile(file));
      return response(
        context,
        HTTP_BAD_REQUEST,
        paramsError.details[0].message.replace(/\\|"/g, ""),
      );
    }
    const data = await taskRepository.createTaskNoteAttachments(context);
    return response(
      context,
      HTTP_CREATED,
      "Task note attachments uploaded successfully",
      data,
    );
  } catch (error) {
    if (req.files) req.files.forEach((file) => removeTempFile(file));
    console.log(`Error creating task note attachments: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

export const deleteTaskNoteAttachment = async (req, res) => {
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
    const data = await taskRepository.deleteTaskNoteAttachment(context);
    return response(
      context,
      HTTP_OK,
      "Task note attachment deleted successfully",
      data,
    );
  } catch (error) {
    console.log(`Error deleting task note attachment: ${error.message}`);
    if (errorResponse(error, context)) return;
  }
};

// --- Task Checklist
export const createTaskChecklist = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateCreateTaskChecklist(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.createTaskChecklist(context);
    return response(
      context,
      HTTP_CREATED,
      "Checklist item created successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error creating checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskChecklists = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskChecklists(context);
    return response(
      context,
      HTTP_OK,
      "Checklist items retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting checklist items: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskChecklistById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskChecklistById(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting checklist item by id: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const updateTaskChecklist = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateUpdateTaskChecklist(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.updateTaskChecklist(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item updated successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error updating checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const completeTaskChecklist = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.completeTaskChecklist(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item completed successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error completing checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const reopenTaskChecklist = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.reopenTaskChecklist(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item reopened successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error reopening checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const deleteTaskChecklist = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.deleteTaskChecklist(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item deleted successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error deleting checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const reorderTaskChecklists = async (req, res) => {
  const context = { req, res };
  try {
    const { error: paramsError } = validateParamsUuId(context);
    const { error } = validateReorderTaskChecklist(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.reorderTaskChecklists(context);
    return response(
      context,
      HTTP_OK,
      "Checklist item reordered successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error reordering checklist item: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// --- Task History Timeline
export const getTaskHistory = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskHistory(context);
    return response(
      context,
      HTTP_OK,
      "Task history retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting task history: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTaskHistoryById = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );
    const data = await taskRepository.getTaskHistoryById(context);
    return response(
      context,
      HTTP_OK,
      "Task history retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting task history: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

// --- Task Time Entries
export const createTaskTimeEntry = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateCreateTaskTimeEntry(context);
    const { error: paramsError } = validateParamsUuId(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }

    const data = await taskRepository.createTaskTimeEntry(context);
    return response(
      context,
      HTTP_CREATED,
      "Task time entry created successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error creating task time entry: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const getTaskTimeEntries = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);

    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await taskRepository.getTaskTimeEntries(context);
    return response(
      context,
      HTTP_OK,
      "Task time entries retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting task time entries: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const getTaskTimeEntry = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);

    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await taskRepository.getTaskTimeEntry(context);
    return response(
      context,
      HTTP_OK,
      "Task time entries retrieved successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error getting task time entries: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
export const updateTaskTimeEntry = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateUpdateTaskTimeEntry(context);
    const { error: paramsError } = validateParamsUuId(context);
    if (error || paramsError) {
      const validationError = error || paramsError;
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${validationError.details[0].message.replace(/\\|"/g, "")}`,
      );
    }
    const data = await taskRepository.updateTaskTimeEntry(context);
    return response(
      context,
      HTTP_OK,
      "Task time entries updated successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error updating task time entry: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};

export const deleteTaskTimeEntry = async (req, res) => {
  const context = { req, res };
  try {
    const { error } = validateParamsUuId(context);
    if (error)
      return response(
        context,
        HTTP_BAD_REQUEST,
        `${error.details[0].message.replace(/\\|"/g, "")}`,
      );

    const data = await taskRepository.deleteTaskTimeEntry(context);
    return response(
      context,
      HTTP_OK,
      "Task time entry deleted successfully.",
      data,
    );
  } catch (error) {
    console.log(`Error deleting task time entry: ${error.message}`);
    const isErrorResponse = errorResponse(error, context);
    if (isErrorResponse) return;
  }
};
