export const otpTemplate = (otp, name = "User") => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Email Verification</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table width="420" style="background:#ffffff;border-radius:8px;padding:30px;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          
          <tr>
            <td style="text-align:center;">
              <h2 style="color:#1f2937;margin-bottom:10px;">Verify your email</h2>
              <p style="color:#4b5563;font-size:14px;">
                Hi ${name}, use the OTP below to verify your account.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:25px 0;text-align:center;">
              <div style="
                font-size:32px;
                letter-spacing:6px;
                font-weight:bold;
                color:#111827;
                background:#f3f4f6;
                padding:14px 20px;
                border-radius:6px;
                display:inline-block;
              ">
                ${otp}
              </div>
            </td>
          </tr>

          <tr>
            <td style="text-align:center;">
              <p style="font-size:13px;color:#6b7280;">
                This OTP expires in <strong>10 minutes</strong>.
              </p>
              <p style="font-size:12px;color:#9ca3af;">
                If you didn’t request this, ignore this email.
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
