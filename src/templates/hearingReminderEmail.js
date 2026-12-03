export const hearingReminderTemplate = ({
  clientName,
  caseTitle,
  caseNumber,
  hearingDate,
  hearingTime,
  courtName,
  courtNumber,
  courtRoom,
  judgeName,
  benchName,
  purpose,
  agenda,
  orgName,
}) => {
  const formattedDate = hearingDate
    ? new Date(hearingDate).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "N/A";

  const formattedTime = hearingTime
    ? new Date(hearingTime).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const fullDateTime = formattedTime
    ? `${formattedDate} at ${formattedTime}`
    : formattedDate;

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Upcoming Court Hearing Reminder</title>
    <style>
      body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; margin: 0; padding: 20px; }
      .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
      .header { background: #0f172a; color: #ffffff; padding: 24px; text-align: center; }
      .header h1 { margin: 0; font-size: 22px; font-weight: 600; }
      .content { padding: 30px; color: #334155; }
      .alert-box { background: #eff6ff; border-left: 4px solid #2563eb; padding: 16px; margin: 20px 0; border-radius: 4px; }
      .alert-box h3 { margin: 0 0 8px 0; color: #1e3a8a; font-size: 18px; }
      .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
      .detail-row:last-child { border-bottom: none; }
      .detail-label { font-weight: 600; color: #475569; }
      .detail-value { color: #0f172a; text-align: right; }
      .badge { display: inline-block; padding: 4px 10px; background: #dbeafe; color: #1e40af; border-radius: 12px; font-size: 12px; font-weight: 600; margin-top: 8px; }
      .notes-box { background: #fffbeb; border: 1px solid #fef3c7; color: #92400e; padding: 12px; border-radius: 6px; font-size: 13px; margin-top: 16px; }
      .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1>Upcoming Court Hearing Alert</h1>
      </div>
      <div class="content">
        <p>Dear <strong>${clientName || "Valued Client"}</strong>,</p>
        <p>This is a reminder from <strong>${orgName || "Law Suite"}</strong> that you have a court hearing scheduled in <strong>2 days</strong>.</p>
        
        <div class="alert-box">
          <h3>[${caseNumber || "CASE"}] ${caseTitle || "Legal Case"}</h3>
          
          <div class="detail-row">
            <span class="detail-label">Hearing Date & Time:</span>
            <span class="detail-value"><strong>${fullDateTime}</strong></span>
          </div>
          
          ${
            courtName
              ? `<div class="detail-row"><span class="detail-label">Court Name:</span><span class="detail-value">${courtName}</span></div>`
              : ""
          }
          ${
            courtNumber
              ? `<div class="detail-row"><span class="detail-label">Court Number:</span><span class="detail-value">${courtNumber}</span></div>`
              : ""
          }
          ${
            courtRoom
              ? `<div class="detail-row"><span class="detail-label">Court Room:</span><span class="detail-value">${courtRoom}</span></div>`
              : ""
          }
          ${
            benchName
              ? `<div class="detail-row"><span class="detail-label">Bench Name:</span><span class="detail-value">${benchName}</span></div>`
              : ""
          }
          ${
            judgeName
              ? `<div class="detail-row"><span class="detail-label">Judge:</span><span class="detail-value">${judgeName}</span></div>`
              : ""
          }
          ${
            purpose
              ? `<div class="detail-row"><span class="detail-label">Purpose:</span><span class="detail-value">${purpose}</span></div>`
              : ""
          }
          ${
            agenda
              ? `<div class="detail-row"><span class="detail-label">Agenda:</span><span class="detail-value">${agenda}</span></div>`
              : ""
          }
        </div>

        <div class="notes-box">
          <strong>Important Instructions:</strong> Please ensure you arrive at least 15-20 minutes before the scheduled time and bring any requested documents or identification.
        </div>

        <p style="margin-top: 20px;">If you have any questions or require assistance, please contact your attorney or legal office immediately.</p>
      </div>
      <div class="footer">
        <p>&copy; ${new Date().getFullYear()} ${orgName || "Law Suite"}. All rights reserved.</p>
      </div>
    </div>
  </body>
  </html>
  `;
};
