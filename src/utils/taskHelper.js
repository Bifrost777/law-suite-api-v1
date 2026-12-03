import prisma from "../config/prismaClient.js";

export const generateTaskNumber = async (organizationId) => {
  const year = new Date().getFullYear();
  const latestTask = await prisma.task.findFirst({
    where: {
      organizationId,
      taskNumber: { startsWith: `TSK-${year}-` },
    },
    orderBy: { createdAt: "desc" },
    select: { taskNumber: true },
  });

  let nextNumber = 1;
  if (latestTask?.taskNumber) {
    const lastSeq = parseInt(latestTask.taskNumber.split("-")[2], 10);
    if (!isNaN(lastSeq)) nextNumber = lastSeq + 1;
  }

  return `TSK-${year}-${String(nextNumber).padStart(6, "0")}`;
};
/**
 * Recalculate and update the task's progress based on checklist completion.
 */
export const updateTaskProgress = async (taskId) => {
  try {
    const total = await prisma.taskChecklist.count({
      where: { taskId },
    });
    const completed = await prisma.taskChecklist.count({
      where: {
        taskId,
        isCompleted: true,
      },
    });
    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
    await prisma.task.update({
      where: { id: taskId },
      data: { progress },
    });
    return {
      total,
      completed,
      progress,
    };
  } catch (error) {
    console.error("Error updating task progress:", error);
    throw error;
  }
};

// const updateTaskProgress = async (taskId) => {
//   const total = await prisma.taskChecklist.count({ where: { taskId } });
//   const completed = await prisma.taskChecklist.count({
//     where: { taskId, isCompleted: true },
//   });
//   const progress = total === 0 ? 0 : Math.round((completed / total) * 100);
//   await prisma.task.update({
//     where: { id: taskId },
//     data: { progress },
//   });
//   return { total, completed, progress };
// };
