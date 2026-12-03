import { Router } from "express";
import {
  createTask,
  getTasks,
  getTask,
  updateTask,
  deleteTask,
  createTaskActivity,
  getTaskActivity,
  updateTaskActivity,
  createTaskNote,
  getTaskNotes,
  getTaskNote,
  updateTaskNote,
  deleteTaskNote,
  deleteTaskActivity,
  createTaskCategory,
  getTaskCategories,
  getTaskCategory,
  updateTaskCategory,
  deleteTaskCategory,
  createTaskChecklist,
  getTaskChecklists,
  getTaskChecklistById,
  updateTaskChecklist,
  completeTaskChecklist,
  reopenTaskChecklist,
  deleteTaskChecklist,
  reorderTaskChecklists,
  getTaskHistory,
  createTaskTimeEntry,
  getTaskTimeEntries,
  updateTaskTimeEntry,
  deleteTaskTimeEntry,
  getTaskTimeEntry,
  getTaskHistoryById,
  getTaskNoteComments,
  createTaskNoteComment,
  getTaskNoteCommentById,
  updateTaskNoteComment,
  deleteTaskNoteComment,
  getTaskNoteAttachments,
  getTaskNoteAttachmentById,
  createTaskNoteAttachments,
  deleteTaskNoteAttachment,
} from "../controllers/taskController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";
import { upload } from "../config/uploadConfig.js";

const router = Router();

// Daily task list / assigned cases view
router.post("/",authorizeUserPermissions("create-task"),upload.single("file"),createTask);
router.get("/", authorizeUserPermissions("view-task"), getTasks);

// task category
router.post("/category",authorizeUserPermissions("create-task-category"),createTaskCategory);
router.get("/category",authorizeUserPermissions("view-task-category"),getTaskCategories);
router.get("/category/:id",authorizeUserPermissions("view-task-category"),getTaskCategory);
router.put("/category/:id",authorizeUserPermissions("update-task-category"), updateTaskCategory);
router.delete("/category/:id",authorizeUserPermissions("delete-task-category"), deleteTaskCategory);

router.put("/time-entries/:id", authorizeUserPermissions("update-task-time-entries"), updateTaskTimeEntry);
router.delete("/time-entries/:id", authorizeUserPermissions("delete-task-time-entries"), deleteTaskTimeEntry);
router.get("/time-entries/:id",authorizeUserPermissions("view-task-time-entries"),getTaskTimeEntry)

// --- Task Notes Routes ---
router.get("/notes/:id", authorizeUserPermissions("view-task-note"), getTaskNote);
router.put("/notes/:id", authorizeUserPermissions("update-task-note"), upload.none(), updateTaskNote);
router.delete("/notes/:id", authorizeUserPermissions("delete-task-note"), deleteTaskNote);

router.get("/notes/:id/comments", authorizeUserPermissions("view-task-note-comment"), getTaskNoteComments);
router.post("/notes/:id/comments", authorizeUserPermissions("create-task-note-comment"), createTaskNoteComment);
router.get("/notes/comments/:id", authorizeUserPermissions("view-task-note-comment"), getTaskNoteCommentById);
router.patch("/notes/comments/:id", authorizeUserPermissions("update-task-note-comment"), updateTaskNoteComment);
router.delete("/notes/comments/:id", authorizeUserPermissions("delete-task-note-comment"), deleteTaskNoteComment);

router.get("/notes/:id/attachments", authorizeUserPermissions("view-task-note"), getTaskNoteAttachments);
router.get("/notes/attachments/:id", authorizeUserPermissions("view-task-note"), getTaskNoteAttachmentById);
router.post("/notes/:id/attachments", authorizeUserPermissions("update-task-note"), upload.array("attachments"), createTaskNoteAttachments);
router.delete("/notes/attachments/:id", authorizeUserPermissions("delete-task-note"), deleteTaskNoteAttachment);

// --- Task Checklist Routes (standalone - by checklist item id) ---
router.get("/checklists/:id", authorizeUserPermissions("view-sub-task"), getTaskChecklistById);
router.put("/checklists/:id", authorizeUserPermissions("update-sub-task"), updateTaskChecklist);
router.patch("/checklists/:id/reorder", authorizeUserPermissions("update-sub-task"), reorderTaskChecklists);
router.patch("/checklists/:id/complete", authorizeUserPermissions("update-sub-task"), completeTaskChecklist);
router.patch("/checklists/:id/reopen", authorizeUserPermissions("update-sub-task"), reopenTaskChecklist);
router.delete("/checklists/:id", authorizeUserPermissions("delete-sub-task"), deleteTaskChecklist);

router.get("/history/:id",authorizeUserPermissions("view-task-history"),getTaskHistoryById);

router.post("/:id/notes",authorizeUserPermissions("create-task-note"),upload.array("attachments"),createTaskNote);
router.get("/:id/notes", authorizeUserPermissions("view-task-note"), getTaskNotes);// get all task notes for a specific task

router.post("/:id/activity",authorizeUserPermissions("update-task"),upload.array("attachments"),createTaskActivity);
router.get("/:id/activity",authorizeUserPermissions("view-task"),getTaskActivity);
router.put("/:id/activity",authorizeUserPermissions("update-task"),upload.array("attachments"),updateTaskActivity);
router.delete("/:id/activity",authorizeUserPermissions("delete-task"),deleteTaskActivity);

// --- Task Checklist Routes (task-scoped - by task id) ---
router.post("/:id/checklists", authorizeUserPermissions("create-sub-task"), createTaskChecklist);
router.get("/:id/checklists", authorizeUserPermissions("view-sub-task"), getTaskChecklists);

// --- Task History Timeline ---
router.get("/:id/history", authorizeUserPermissions("view-task-history"), getTaskHistory);

// --- Task Time Entry Routes ---
router.post("/:id/time-entries", authorizeUserPermissions("create-task-time-entries"), createTaskTimeEntry);
router.get("/:id/time-entries", authorizeUserPermissions("view-task-time-entries"), getTaskTimeEntries);

router.get("/:id", authorizeUserPermissions("view-task"), getTask);
router.put("/:id",authorizeUserPermissions("update-task"),upload.single("file"),updateTask,);
router.delete("/:id", authorizeUserPermissions("delete-task"), deleteTask);

export default router;
