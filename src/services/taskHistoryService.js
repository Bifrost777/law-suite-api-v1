import prisma from "../config/prismaClient.js";
import { TaskHistoryAction } from "@prisma/client";


/**
 * Re-export TaskHistoryAction enum for use across controllers and repositories.
 * Usage: TaskHistoryAction.checklist_reordered, TaskHistoryAction.created, etc.
 */
export { TaskHistoryAction };

/**
 * Tracked fields map: Prisma field name → TaskHistoryAction
 * Fields listed here will create individual history rows when changed.
 */
const TRACKED_FIELD_MAP = {
  status: TaskHistoryAction.status_changed,
  priority: TaskHistoryAction.priority_changed,
  progress: TaskHistoryAction.progress_updated,
  dueDate: TaskHistoryAction.due_date_changed,
  startDate: TaskHistoryAction.start_date_changed,
  // assignedToId is handled specially (assigned/unassigned/reassigned)
  // labels is handled specially (label_added/label_removed)
};

/**
 * Log a single task history entry.
 *
 * @param {Object} params
 * @param {string} params.taskId
 * @param {TaskHistoryAction|string} params.action - TaskHistoryAction enum value
 * @param {string} params.changedById
 * @param {string} [params.fieldName]
 * @param {*} [params.oldValue]
 * @param {*} [params.newValue]
 * @param {string} [params.remarks]
 * @param {PrismaClient} [params.tx] - Optional transaction client
 */
export const logHistory = async ({
  taskId,
  action,
  changedById,
  fieldName = null,
  oldValue = null,
  newValue = null,
  remarks = null,
  tx = null,
}) => {
  // Validate that action is a valid enum value to prevent typo mistakes
  if (!Object.values(TaskHistoryAction).includes(action)) {
    throw new Error(
      `Invalid TaskHistoryAction: "${action}". Must be one of: ${Object.values(TaskHistoryAction).join(", ")}`,
    );
  }

  const client = tx || prisma;
  return client.taskHistory.create({
    data: {
      taskId,
      action,
      changedById,
      fieldName,
      oldValue,
      newValue,
      remarks,
    },
  });
};

/**
 * Compare old task vs new task and create individual history rows
 * for each changed tracked field.
 *
 * @param {Object} params
 * @param {string} params.taskId
 * @param {string} params.changedById
 * @param {Object} params.oldTask - The task before update
 * @param {Object} params.newTask - The task after update
 * @param {PrismaClient} [params.tx] - Optional transaction client
 */
export const logFieldChanges = async ({
  taskId,
  changedById,
  oldTask,
  newTask,
  tx = null,
}) => {
  const historyEntries = [];

  // --- Track standard mapped fields ---
  for (const [field, action] of Object.entries(TRACKED_FIELD_MAP)) {
    const oldVal = oldTask[field];
    const newVal = newTask[field];

    // Compare values (handle dates, decimals, nulls)
    const oldStr = oldVal instanceof Date ? oldVal.toISOString() : String(oldVal ?? "");
    const newStr = newVal instanceof Date ? newVal.toISOString() : String(newVal ?? "");

    if (oldStr !== newStr) {
      historyEntries.push(
        logHistory({
          taskId,
          action,
          changedById,
          fieldName: field,
          oldValue: oldVal ?? null,
          newValue: newVal ?? null,
          tx,
        }),
      );
    }
  }

  // --- Track assignment changes ---
  const oldAssignee = oldTask.assignedToId;
  const newAssignee = newTask.assignedToId;

  if (oldAssignee !== newAssignee) {
    let action;
    if (!oldAssignee && newAssignee) {
      action = TaskHistoryAction.assigned;
    } else if (oldAssignee && !newAssignee) {
      action = TaskHistoryAction.unassigned;
    } else {
      action = TaskHistoryAction.reassigned;
    }

    historyEntries.push(
      logHistory({
        taskId,
        action,
        changedById,
        fieldName: "assignedToId",
        oldValue: oldAssignee
          ? { id: oldAssignee, name: oldTask.assignedTo?.fullName ?? null }
          : null,
        newValue: newAssignee
          ? { id: newAssignee, name: newTask.assignedTo?.fullName ?? null }
          : null,
        tx,
      }),
    );
  }

  // --- Track label changes ---
  const oldLabels = oldTask.labels || [];
  const newLabels = newTask.labels || [];

  const addedLabels = newLabels.filter((l) => !oldLabels.includes(l));
  const removedLabels = oldLabels.filter((l) => !newLabels.includes(l));

  for (const label of addedLabels) {
    historyEntries.push(
      logHistory({
        taskId,
        action: TaskHistoryAction.label_added,
        changedById,
        fieldName: "labels",
        oldValue: null,
        newValue: label,
        tx,
      }),
    );
  }

  for (const label of removedLabels) {
    historyEntries.push(
      logHistory({
        taskId,
        action: TaskHistoryAction.label_removed,
        changedById,
        fieldName: "labels",
        oldValue: label,
        newValue: null,
        tx,
      }),
    );
  }

  // --- Track completion ---
  if (!oldTask.completedAt && newTask.completedAt) {
    historyEntries.push(
      logHistory({
        taskId,
        action: TaskHistoryAction.completed,
        changedById,
        fieldName: "completedAt",
        oldValue: null,
        newValue: newTask.completedAt,
        tx,
      }),
    );
  } else if (oldTask.completedAt && !newTask.completedAt) {
    historyEntries.push(
      logHistory({
        taskId,
        action: TaskHistoryAction.reopened,
        changedById,
        fieldName: "completedAt",
        oldValue: oldTask.completedAt,
        newValue: null,
        tx,
      }),
    );
  }

  // --- Track generic field updates (title, description, etc.) ---
  const genericFields = ["title", "description"];
  for (const field of genericFields) {
    const oldVal = String(oldTask[field] ?? "");
    const newVal = String(newTask[field] ?? "");
    if (oldVal !== newVal) {
      historyEntries.push(
        logHistory({
          taskId,
          action: TaskHistoryAction.updated,
          changedById,
          fieldName: field,
          oldValue: oldTask[field] ?? null,
          newValue: newTask[field] ?? null,
          tx,
        }),
      );
    }
  }

  // Execute all history inserts
  if (historyEntries.length > 0) {
    await Promise.all(historyEntries);
  }

  return historyEntries.length;
};

export default {
  logHistory,
  logFieldChanges,
};
