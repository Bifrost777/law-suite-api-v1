import prisma from "../config/prismaClient.js";
import { sendTaskReminderMail } from "../services/otpService.js";
import { checkTenantEmailReadiness } from "../repository/emailSettingsRepository.js";
import { createAndSendNotification } from "../services/notificationService.js";



export const calculateInitialReminderAt = (
  dueDateInput,
  startDateInput = null,
  createdAtInput = null,
  nowInput = null
) => {
  if (!dueDateInput) return { reminderAt: null, reminderCompleted: true };

  const now = nowInput ? new Date(nowInput) : new Date();
  const dueDate = new Date(dueDateInput);

  if (dueDate <= now) return { reminderAt: null, reminderCompleted: true };

  const effectiveStartDate = startDateInput
    ? new Date(startDateInput)
    : createdAtInput
    ? new Date(createdAtInput)
    : now;

  const taskDurationHours = (dueDate.getTime() - effectiveStartDate.getTime()) / (1000 * 60 * 60);
  const hoursRemaining = (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (taskDurationHours > 48) {
    if (hoursRemaining > 24) {
      const target72h = new Date(dueDate.getTime() - 72 * 60 * 60 * 1000);
      const reminderAt = target72h > now ? target72h : new Date(dueDate.getTime() - 24 * 60 * 60 * 1000);
      return { reminderAt, reminderCompleted: false };
    }
    return { reminderAt: new Date(dueDate.getTime() - 6 * 60 * 60 * 1000), reminderCompleted: false };
  }

  if (taskDurationHours > 24) {
    if (hoursRemaining > 6) {
      const target24h = new Date(dueDate.getTime() - 24 * 60 * 60 * 1000);
      const reminderAt = target24h > now ? target24h : new Date(dueDate.getTime() - 6 * 60 * 60 * 1000);
      return { reminderAt, reminderCompleted: false };
    }
    return { reminderAt: new Date(dueDate.getTime() - 6 * 60 * 60 * 1000), reminderCompleted: false };
  }

  const target6h = new Date(dueDate.getTime() - 6 * 60 * 60 * 1000);
  const reminderAt = target6h > now ? target6h : now;
  return { reminderAt, reminderCompleted: false };
};


export const processTaskReminders = async () => {
  try {
    const now = new Date();

    const uninitializedTasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        completedAt: null,
        status: { notIn: ["completed", "cancelled"] },
        reminderSent: true,
        reminderCompleted: false,
        reminderAt: null,
        dueDate: { gt: now },
        assignedToId: { not: null },
      },
      take: 100, 
    });

    for (const task of uninitializedTasks) {
      const initResult = calculateInitialReminderAt(
        task.dueDate,
        task.startDate,
        task.createdAt,
        now
      );

      if (initResult) {
        await prisma.task.updateMany({
          where: { id: task.id, reminderAt: null, reminderCompleted: false },
          data: {
            reminderAt: initResult.reminderAt,
            reminderCompleted: initResult.reminderCompleted,
          },
        });
      }
    }

    const dueReminderTasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        completedAt: null,
        status: { notIn: ["completed", "cancelled"] },
        reminderSent: true,
        reminderCompleted: false,
        reminderAt: { lte: now },
        dueDate: { gt: now },
        assignedToId: { not: null },
      },
      include: {
        assignedTo: {
          select: {
            id: true,
            email: true,
            fullName: true,
            firstName: true,
          },
        },
      },
    });

    if (dueReminderTasks.length === 0) {
      return;
    }

    console.log(
      `[TaskReminderCron] Found ${dueReminderTasks.length} task(s) due for reminder. Processing pipeline...`
    );

    for (const task of dueReminderTasks) {
      try {
        const assignedUser = task.assignedTo;
        if (!assignedUser || !assignedUser.email) {
          continue;
        }

        // Check full status hierarchy: Org active, Tenant active, User active, SMTP isEnabled
        const readiness = await checkTenantEmailReadiness(
          task.organizationId,
          assignedUser.id,
        );

        if (!readiness.isReady) {
          console.log(
            `[TaskReminderCron] Skipping Task #${task.id} (${task.title}): ${readiness.reason}. Leaving reminder state untouched for retry.`,
          );
          continue;
        }

        const effectiveStartDate = task.startDate ? new Date(task.startDate) : new Date(task.createdAt);
        const dueDate = new Date(task.dueDate);
        const originalReminderAt = task.reminderAt;

        const taskDurationHours = (dueDate.getTime() - effectiveStartDate.getTime()) / (1000 * 60 * 60);
        const hoursRemaining = (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60);

        let reminderLabel = null;
        let nextReminderAt = null;
        let nextReminderCompleted = false;

        const target24h = new Date(dueDate.getTime() - 24 * 60 * 60 * 1000);
        const target6h = new Date(dueDate.getTime() - 6 * 60 * 60 * 1000);

        if (taskDurationHours > 48 && hoursRemaining > 24) {
          reminderLabel = "3-day reminder";
          nextReminderAt = target24h;
        } else if (taskDurationHours > 24 && hoursRemaining > 6) {
          reminderLabel = "1-day reminder";
          nextReminderAt = target6h;
        } else if (taskDurationHours <= 24) {
          reminderLabel = "Due soon reminder";
          nextReminderAt = null;
          nextReminderCompleted = true; // Completed after single email
        } else {
          reminderLabel = "6-hour reminder";
          nextReminderAt = null;
          nextReminderCompleted = true; // Completed after final email
        }

        const lockResult = await prisma.task.updateMany({
          where: {
            id: task.id,
            reminderAt: originalReminderAt,
            reminderCompleted: false,
          },
          data: {
            reminderAt: nextReminderAt,
            reminderCompleted: nextReminderCompleted,
          },
        });

        if (lockResult.count === 0) {
          continue;
        }

        const userName = assignedUser.fullName || assignedUser.firstName || "Employee";

        try {
          const mailInfo = await sendTaskReminderMail({
            to: assignedUser.email,
            name: userName,
            taskTitle: task.title,
            taskNumber: task.taskNumber,
            dueDate: task.dueDate,
            reminderLabel,
            organizationId: task.organizationId,
            recipientUserId: assignedUser.id,
          });

          if (!mailInfo) {
            // If email was not dispatched, revert claim so it can retry
            await prisma.task.updateMany({
              where: {
                id: task.id,
                reminderAt: nextReminderAt,
                reminderCompleted: nextReminderCompleted,
              },
              data: {
                reminderAt: originalReminderAt,
                reminderCompleted: false,
              },
            });
            continue;
          }

          console.log(
            `[TaskReminderCron] Sent ${reminderLabel} for Task #${task.id} (${task.title}). Status: ${
              nextReminderCompleted ? "COMPLETED" : `Next at ${nextReminderAt.toISOString()}`
            }.`
          );

          createAndSendNotification({
            organizationId: task.organizationId,
            recipientId: assignedUser.id,
            title: "Task Due Reminder",
            message: `Task "${task.title}" is due soon (${reminderLabel}).`,
            type: "task_reminder",
            entityType: "task",
            entityId: task.id,
            metadata: { taskId: task.id, taskNumber: task.taskNumber, reminderLabel },
          });
        } catch (mailError) {
          console.error(
            `[TaskReminderCron] Email dispatch failed for Task #${task.id} (${reminderLabel}). Reverting claim:`,
            mailError?.message || mailError
          );

          await prisma.task.updateMany({
            where: {
              id: task.id,
              reminderAt: nextReminderAt,
              reminderCompleted: nextReminderCompleted,
            },
            data: {
              reminderAt: originalReminderAt,
              reminderCompleted: false,
            },
          });
        }
      } catch (taskError) {
        console.error(
          `[TaskReminderCron] Error processing task #${task.id}:`,
          taskError?.message || taskError
        );
      }
    }

    console.log("[TaskReminderCron] Finished processing task reminder pipeline.");
  } catch (error) {
    console.error("[TaskReminderCron] Error in task reminder cron:", error?.message || error);
  }
};
