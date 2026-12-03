export const caseStatusTemplate = ({
  clientName,
  caseTitle,
  caseNumber,
  previousStatus,
  newStatus,
  orgName,
  remarks,
}) => {
  const formatStatus = (str) =>
    str
      ? str
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, (l) => l.toUpperCase())
      : "N/A";

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Case Status Update</title>
    <style>
      body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; margin: 0; padding: 20px; }
      .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
      .header { background: #0f172a; color: #ffffff; padding: 24px; text-align: center; }
      .header h1 { margin: 0; font-size: 22px; font-weight: 600; }
      .content { padding: 30px; color: #334155; }
      .case-card { background: #f8fafc; border-left: 4px solid #0284c7; padding: 16px; margin: 20px 0; border-radius: 4px; }
      .case-card h3 { margin: 0 0 8px 0; color: #0f172a; font-size: 18px; }
      .case-detail { font-size: 14px; color: #475569; margin: 6px 0; }
      .status-box { display: flex; align-items: center; justify-content: space-between; background: #f1f5f9; padding: 12px 16px; border-radius: 6px; margin-top: 12px; }
      .status-badge { display: inline-block; padding: 6px 12px; border-radius: 12px; font-size: 13px; font-weight: 600; }
      .status-old { background: #e2e8f0; color: #475569; text-decoration: line-through; }
      .status-new { background: #dbeafe; color: #1e40af; }
      .remarks-box { background: #fffbeb; border: 1px solid #fef3c7; color: #92400e; padding: 12px; border-radius: 6px; font-size: 13px; margin-top: 12px; }
      .footer { background: #f1f5f9; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1>Case Status Update</h1>
      </div>
      <div class="content">
        <p>Dear <strong>${clientName || "Valued Client"}</strong>,</p>
        <p>This is to inform you that there has been an update to your case status with <strong>${orgName || "Law Suite"}</strong>:</p>
        
        <div class="case-card">
          <h3>[${caseNumber}] ${caseTitle}</h3>
          <div class="status-box">
            <div>
              <span class="case-detail">Previous Status:</span>
              <span class="status-badge status-old">${formatStatus(previousStatus)}</span>
            </div>
            <div>
              <span class="case-detail">New Status:</span>
              <span class="status-badge status-new">${formatStatus(newStatus)}</span>
            </div>
          </div>
          ${
            remarks
              ? `<div class="remarks-box"><strong>Remarks:</strong> ${remarks}</div>`
              : ""
          }
        </div>

        <p>If you have any questions regarding this update, please contact your assigned attorney or legal office.</p>
      </div>
      <div class="footer">
        <p>&copy; ${new Date().getFullYear()} ${orgName || "Law Suite"}. All rights reserved.</p>
      </div>
    </div>
  </body>
  </html>
  `;
};
