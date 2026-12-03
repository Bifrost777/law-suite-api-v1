export const pendingPaymentReminderTemplate = ({
  name = "Admin",
  orgName = "Organization",
  planName = "Subscription Plan",
  amount = 0,
  orderId = "N/A",
  hoursRemaining = 72,
  expiryDate = null,
}) => {
  const formattedDate = expiryDate
    ? new Date(expiryDate).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "soon";

  const formattedAmount = Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });

  const badgeBg = hoursRemaining <= 6 ? "#fee2e2" : hoursRemaining <= 24 ? "#fef3c7" : "#e0f2fe";
  const badgeColor = hoursRemaining <= 6 ? "#991b1b" : hoursRemaining <= 24 ? "#92400e" : "#0369a1";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Pending Payment Reminder</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 0;">
        <table width="520" style="background:#ffffff;border-radius:8px;padding:32px;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          
          <!-- Header -->
          <tr>
            <td style="text-align:center;padding-bottom:20px;border-bottom:1px solid #e5e7eb;">
              <h2 style="color:#111827;margin:0 0 8px 0;font-size:22px;">Law Suite</h2>
              <span style="background:${badgeBg};color:${badgeColor};font-size:13px;font-weight:bold;padding:6px 16px;border-radius:12px;display:inline-block;">
                Pending Payment - ${hoursRemaining} Hours Remaining
              </span>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding-top:24px;">
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 16px 0;">
                Hello <strong>${name}</strong>,
              </p>
              <p style="color:#4b5563;font-size:14px;line-height:1.6;margin:0 0 20px 0;">
                You have an incomplete payment order for <strong>${orgName}</strong>. Your payment window will expire in <strong>${hoursRemaining} hour${hoursRemaining > 1 ? "s" : ""}</strong>.
              </p>
            </td>
          </tr>

          <!-- Order Summary Card -->
          <tr>
            <td>
              <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:20px;margin-bottom:24px;">
                <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#374151;">
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Organization:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;">${orgName}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Plan / License:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;">${planName}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Total Amount Due:</td>
                    <td style="padding:6px 0;font-weight:bold;color:#dc2626;text-align:right;">₹${formattedAmount}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Order ID:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;font-family:monospace;">${orderId}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Order Expiry:</td>
                    <td style="padding:6px 0;font-weight:bold;color:#dc2626;text-align:right;">${formattedDate}</td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- Action Info -->
          <tr>
            <td>
              <p style="color:#4b5563;font-size:14px;line-height:1.6;margin:0 0 24px 0;">
                Please complete your payment before the order expires to activate services and maintain uninterrupted access for your organization.
              </p>
            </td>
          </tr>

          <!-- Support Footer -->
          <tr>
            <td style="text-align:center;padding-top:16px;border-top:1px solid #e5e7eb;">
              <p style="font-size:13px;color:#6b7280;margin:0 0 12px 0;">
                If you have already paid or need help, please ignore this message or contact Law Suite support.
              </p>
              <p style="font-size:12px;color:#9ca3af;margin:0;">
                © ${new Date().getFullYear()} Law Suite. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
};
