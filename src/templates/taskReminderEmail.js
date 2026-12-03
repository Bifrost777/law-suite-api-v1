export const taskReminderTemplate = ({
  name,
  taskTitle,
  taskNumber,
  dueDate,
  reminderLabel,
}) => {
  const formattedDueDate = dueDate
    ? new Date(dueDate).toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "N/A";

  const displayTitle = taskNumber ? `[${taskNumber}] ${taskTitle}` : taskTitle;

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Task Reminder</title>
    <style>
      body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; margin: 0; padding: 20px; }
      .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
      .header { background: #1e293b; color: #ffffff; padding: 24px; text-align: center; }
      .header h1 { margin: 0; font-size: 22px; font-weight: 600; }
      .content { padding: 30px; color: #334155; }
      .task-card { background: #f8fafc; border-left: 4px solid #3b82f6; padding: 16px; margin: 20px 0; border-radius: 4px; }
      .task-card h3 { margin: 0 0 8px 0; color: #0f172a; font-size: 18px; }
      .task-detail { font-size: 14px; color: #64748b; margin: 4px 0; }
      .badge { display: inline-block; padding: 4px 10px; background: #dbeafe; color: #1e40af; border-radius: 12px; font-size: 12px; font-weight: 600; margin-top: 8px; }
      .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1>Task Due Date Reminder</h1>
      </div>
      <div class="content">
        <p>Hello <strong>${name || "Team Member"}</strong>,</p>
        <p>This is a reminder regarding a task assigned to you that is due soon (${reminderLabel}):</p>
        <div class="task-card">
          <h3>${displayTitle}</h3>
          <p class="task-detail"><strong>Due Date:</strong> ${formattedDueDate}</p>
          <span class="badge">${reminderLabel}</span>
        </div>
        <p>Please review and complete your task prior to the deadline.</p>
      </div>
      <div class="footer">
        <p>&copy; ${new Date().getFullYear()} Law Suite. All rights reserved.</p>
      </div>
    </div>
  </body>
  </html>
  `;
};
