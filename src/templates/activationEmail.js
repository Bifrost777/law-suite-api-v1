export const activationTemplate = (name = "User", tenantName = "Organization") => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Account Activated</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table width="480" style="background:#ffffff;border-radius:8px;padding:30px;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          
          <tr>
            <td style="text-align:center;">
              <h2 style="color:#111827;margin-bottom:10px;">Account Activated!</h2>
              <p style="color:#4b5563;font-size:14px;line-height:1.5;">
                Hello <strong>${name}</strong>,<br>
                Great news! Your organization account for <strong>${tenantName}</strong> has been successfully activated.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 0;text-align:center;">
              <div style="
                background:#f0fdf4;
                border:1px solid #bbf7d0;
                color:#166534;
                padding:16px;
                border-radius:6px;
                font-size:14px;
                text-align:left;
              ">
                <p style="margin:0 0 8px 0;"><strong>Status:</strong> Active</p>
                <p style="margin:0;">You can now log in to access your dashboard and legal tools.</p>
              </div>
            </td>
          </tr>

          <tr>
            <td style="text-align:center;padding-top:10px;">
              <p style="font-size:13px;color:#6b7280;">
                If you have any questions or require assistance, please contact support.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding-top:25px;text-align:center;font-size:12px;color:#9ca3af;">
              © ${new Date().getFullYear()} Law Suite. All rights reserved.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
