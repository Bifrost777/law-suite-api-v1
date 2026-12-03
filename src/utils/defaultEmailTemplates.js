/**
 * Default Email Templates & Metadata for Organization Operational Notifications
 */

export const NOTIFICATION_TYPES = {
  TASK_REMINDER: "task_reminder",
  HEARING_REMINDER: "hearing_reminder",
  CASE_STATUS_UPDATE: "case_status_update",
  APPOINTMENT_REMINDER: "appointment_reminder",
  DOCUMENT_EXPIRY: "document_expiry",
};

export const TEMPLATE_TYPES_METADATA = [
  {
    type: "task_reminder",
    name: "Task Due Reminder",
    description: "Alerts assignees when an assigned task deadline is approaching.",
    placeholders: [
      { key: "{{name}}", description: "Assignee's full name" },
      { key: "{{taskTitle}}", description: "Title of the task" },
      { key: "{{taskNumber}}", description: "Unique task reference number / ID" },
      { key: "{{dueDate}}", description: "Formatted task due date & time" },
      { key: "{{reminderLabel}}", description: "Reminder window (e.g. 24 hours remaining, 6 hours remaining)" },
      { key: "{{orgName}}", description: "Organization / Law Firm name" },
    ],
    sampleData: {
      name: "Adv. Rajesh Sharma",
      taskTitle: "File Written Statement in Suit No. 102/2026",
      taskNumber: "TSK-8921",
      dueDate: "Tomorrow at 05:00 PM",
      reminderLabel: "24 hours remaining",
      orgName: "Lex Chambers Law Firm",
    },
  },
  {
    type: "hearing_reminder",
    name: "Court Hearing Alert",
    description: "Alerts clients and lawyers before an upcoming scheduled court hearing.",
    placeholders: [
      { key: "{{clientName}}", description: "Client's full name" },
      { key: "{{caseTitle}}", description: "Title / Caption of the case" },
      { key: "{{caseNumber}}", description: "Court case number" },
      { key: "{{hearingDate}}", description: "Scheduled hearing date" },
      { key: "{{hearingTime}}", description: "Scheduled hearing time" },
      { key: "{{courtName}}", description: "Court Name / Forum" },
      { key: "{{courtNumber}}", description: "Court Number" },
      { key: "{{courtRoom}}", description: "Courtroom details" },
      { key: "{{judgeName}}", description: "Presiding Judge Name" },
      { key: "{{benchName}}", description: "Bench Name (Division / Single)" },
      { key: "{{purpose}}", description: "Purpose / Stage of hearing (e.g., Arguments, Evidence)" },
      { key: "{{orgName}}", description: "Organization / Law Firm name" },
    ],
    sampleData: {
      clientName: "Vikram Malhotra",
      caseTitle: "State vs. ABC Infra Logistics Ltd.",
      caseNumber: "CRL-APP-405/2025",
      hearingDate: "28 August 2026",
      hearingTime: "10:30 AM",
      courtName: "High Court of Delhi",
      courtNumber: "Court 14",
      courtRoom: "Room 302, Block A",
      judgeName: "Hon'ble Justice S. K. Verma",
      benchName: "Division Bench II",
      purpose: "Final Arguments",
      orgName: "Lex Chambers Law Firm",
    },
  },
  {
    type: "case_status_update",
    name: "Case Status Update",
    description: "Notifies clients when their legal case status is updated.",
    placeholders: [
      { key: "{{clientName}}", description: "Client's full name" },
      { key: "{{caseTitle}}", description: "Case title" },
      { key: "{{caseNumber}}", description: "Court case number" },
      { key: "{{previousStatus}}", description: "Previous stage/status" },
      { key: "{{newStatus}}", description: "New updated status" },
      { key: "{{remarks}}", description: "Notes or remarks entered by legal counsel" },
      { key: "{{orgName}}", description: "Organization / Law Firm name" },
    ],
    sampleData: {
      clientName: "Pooja Hegde",
      caseTitle: "Property Title Partition Dispute",
      caseNumber: "CS-OS-1029/2024",
      previousStatus: "Investigation / Pre-Trial",
      newStatus: "Hearing Scheduled",
      remarks: "Notice issued to respondent. Reply due on next hearing date.",
      orgName: "Lex Chambers Law Firm",
    },
  },
  {
    type: "appointment_reminder",
    name: "Appointment Reminder",
    description: "Reminds clients and advocates about scheduled consultations or meetings.",
    placeholders: [
      { key: "{{clientName}}", description: "Client's full name" },
      { key: "{{lawyerName}}", description: "Advocate's full name" },
      { key: "{{appointmentDate}}", description: "Date of the appointment" },
      { key: "{{appointmentTime}}", description: "Time of the appointment" },
      { key: "{{meetingType}}", description: "Type of meeting (In-Person, Video Call, Phone)" },
      { key: "{{meetingLink}}", description: "Video meeting link (if virtual)" },
      { key: "{{location}}", description: "Office address or room (if in-person)" },
      { key: "{{subject}}", description: "Appointment topic / consultation subject" },
      { key: "{{orgName}}", description: "Organization / Law Firm name" },
    ],
    sampleData: {
      clientName: "Ananya Roy",
      lawyerName: "Adv. Sanjay Mehta",
      appointmentDate: "26 August 2026",
      appointmentTime: "03:00 PM",
      meetingType: "Video Call",
      meetingLink: "https://meet.google.com/abc-defg-hij",
      location: "Virtual Meeting",
      subject: "Commercial Contract Review & Consultation",
      orgName: "Lex Chambers Law Firm",
    },
  },
  {
    type: "document_expiry",
    name: "Document Expiry Alert",
    description: "Alerts staff and clients when a critical case document or certificate is nearing expiry.",
    placeholders: [
      { key: "{{clientName}}", description: "Client or Contact person's name" },
      { key: "{{documentName}}", description: "Name of the expiring document" },
      { key: "{{documentType}}", description: "Type/Category of document" },
      { key: "{{caseNumber}}", description: "Associated case number" },
      { key: "{{caseTitle}}", description: "Associated case title" },
      { key: "{{expiryDate}}", description: "Document expiration date" },
      { key: "{{daysRemaining}}", description: "Number of days remaining before expiration" },
      { key: "{{orgName}}", description: "Organization / Law Firm name" },
    ],
    sampleData: {
      clientName: "Rohan Kapoor",
      documentName: "Special Power of Attorney (SPA)",
      documentType: "Affidavit / Identity",
      caseNumber: "CS-COMM-89/2025",
      caseTitle: "Kapoor Enterprises vs. Delta Logistics",
      expiryDate: "15 September 2026",
      daysRemaining: "21",
      orgName: "Lex Chambers Law Firm",
    },
  },
];

export const DEFAULT_EMAIL_TEMPLATES = [
  {
    type: "task_reminder",
    name: "Task Due Reminder",
    subject: "Task Due Reminder: {{taskTitle}} ({{reminderLabel}})",
    body: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Task Reminder</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="background-color: #1e293b; padding: 24px 30px; text-align: left;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600; letter-spacing: 0.5px;">{{orgName}}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 30px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Task Due Reminder</h2>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Hello <strong>{{name}}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                This is an automated reminder regarding an upcoming task deadline assigned to you.
              </p>

              <!-- Task Card -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #3b82f6; border-radius: 6px; padding: 18px 20px; margin-bottom: 24px;">
                <p style="margin: 0 0 8px 0; font-size: 15px; font-weight: 600; color: #1e293b;">
                  {{taskTitle}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #64748b;">
                  <strong>Task Ref:</strong> {{taskNumber}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #b91c1c; font-weight: 600;">
                  <strong>Due Date:</strong> {{dueDate}}
                </p>
                <p style="margin: 0; font-size: 13px; color: #64748b;">
                  <strong>Status Window:</strong> {{reminderLabel}}
                </p>
              </div>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Please ensure necessary action is taken prior to the deadline. Log in to your portal to review notes, checklists, and attachments.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                This is an automated notification from {{orgName}}. Please do not reply directly to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim(),
  },
  {
    type: "hearing_reminder",
    name: "Court Hearing Alert",
    subject: "Upcoming Court Hearing Alert: [{{caseNumber}}] {{caseTitle}}",
    body: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Court Hearing Reminder</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="background-color: #0f172a; padding: 24px 30px; text-align: left;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">{{orgName}}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 30px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Upcoming Court Hearing Notice</h2>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Dear <strong>{{clientName}}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Please be advised of an upcoming court hearing scheduled in relation to your legal matter:
              </p>

              <!-- Hearing Details Box -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #d97706; border-radius: 6px; padding: 20px; margin-bottom: 24px;">
                <table width="100%" border="0" cellspacing="0" cellpadding="4">
                  <tr>
                    <td width="35%" style="font-size: 13px; color: #64748b; font-weight: 600;">Case Number:</td>
                    <td style="font-size: 13px; color: #1e293b; font-weight: 600;">{{caseNumber}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Case Caption:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{caseTitle}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Hearing Date:</td>
                    <td style="font-size: 13px; color: #b45309; font-weight: 700;">{{hearingDate}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Hearing Time:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{hearingTime}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Court / Forum:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{courtName}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Courtroom:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{courtRoom}} ({{courtNumber}})</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Bench / Judge:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{judgeName}} - {{benchName}}</td>
                  </tr>
                  <tr>
                    <td style="font-size: 13px; color: #64748b; font-weight: 600;">Purpose / Stage:</td>
                    <td style="font-size: 13px; color: #1e293b;">{{purpose}}</td>
                  </tr>
                </table>
              </div>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Please ensure you are available and coordinate with your designated counsel for any pre-hearing briefs or document requirements.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                Notification generated by {{orgName}}. Contact your legal counsel for any queries.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim(),
  },
  {
    type: "case_status_update",
    name: "Case Status Update",
    subject: "Case Status Update: [{{caseNumber}}] {{caseTitle}}",
    body: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Case Status Update</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="background-color: #1e293b; padding: 24px 30px; text-align: left;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">{{orgName}}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 30px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Case Progress Update</h2>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Dear <strong>{{clientName}}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                The status of your case <strong>[{{caseNumber}}] {{caseTitle}}</strong> has been updated.
              </p>

              <!-- Status Box -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #10b981; border-radius: 6px; padding: 18px 20px; margin-bottom: 24px;">
                <p style="margin: 0 0 8px 0; font-size: 13px; color: #64748b;">
                  <strong>Previous Status:</strong> <span style="text-decoration: line-through;">{{previousStatus}}</span>
                </p>
                <p style="margin: 0 0 10px 0; font-size: 15px; color: #065f46; font-weight: 700;">
                  <strong>New Status:</strong> {{newStatus}}
                </p>
                <p style="margin: 0; font-size: 13px; color: #334155; line-height: 1.5;">
                  <strong>Counsel Remarks:</strong> {{remarks}}
                </p>
              </div>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                You can log in to your client portal to review recent documents, hearing schedules, and timeline notes.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                Notification generated by {{orgName}}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim(),
  },
  {
    type: "appointment_reminder",
    name: "Appointment Reminder",
    subject: "Appointment Reminder: {{subject}} with {{lawyerName}}",
    body: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Appointment Reminder</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="background-color: #1e293b; padding: 24px 30px; text-align: left;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">{{orgName}}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 30px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Consultation Appointment Reminder</h2>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Hello <strong>{{clientName}}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                This is a reminder for your upcoming legal consultation appointment:
              </p>

              <!-- Appointment Card -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #6366f1; border-radius: 6px; padding: 18px 20px; margin-bottom: 24px;">
                <p style="margin: 0 0 8px 0; font-size: 15px; font-weight: 600; color: #1e293b;">
                  {{subject}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #64748b;">
                  <strong>Counsel:</strong> {{lawyerName}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #4338ca; font-weight: 600;">
                  <strong>Date & Time:</strong> {{appointmentDate}} at {{appointmentTime}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #64748b;">
                  <strong>Meeting Mode:</strong> {{meetingType}}
                </p>
                <p style="margin: 0; font-size: 13px; color: #64748b;">
                  <strong>Location / Link:</strong> <a href="{{meetingLink}}" style="color: #4f46e5;">{{meetingLink}}</a> {{location}}
                </p>
              </div>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Please be prepared with any relevant documents or questions for your session.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                Notification from {{orgName}}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim(),
  },
  {
    type: "document_expiry",
    name: "Document Expiry Alert",
    subject: "Document Expiry Alert: {{documentName}} ({{daysRemaining}} days remaining)",
    body: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Document Expiry Alert</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">
          <!-- Header -->
          <tr>
            <td style="background-color: #1e293b; padding: 24px 30px; text-align: left;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600;">{{orgName}}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 30px;">
              <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Document Expiration Notice</h2>
              <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Hello <strong>{{clientName}}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                A critical document associated with case <strong>[{{caseNumber}}] {{caseTitle}}</strong> is approaching its expiration date:
              </p>

              <!-- Document Box -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #ef4444; border-radius: 6px; padding: 18px 20px; margin-bottom: 24px;">
                <p style="margin: 0 0 8px 0; font-size: 15px; font-weight: 600; color: #1e293b;">
                  {{documentName}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #64748b;">
                  <strong>Category:</strong> {{documentType}}
                </p>
                <p style="margin: 0 0 6px 0; font-size: 13px; color: #b91c1c; font-weight: 600;">
                  <strong>Expiry Date:</strong> {{expiryDate}}
                </p>
                <p style="margin: 0; font-size: 13px; color: #64748b;">
                  <strong>Time Remaining:</strong> {{daysRemaining}} days
                </p>
              </div>

              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
                Please upload the renewed or updated version to prevent procedural delays in your legal proceedings.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                Notification from {{orgName}}.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim(),
  },
];
