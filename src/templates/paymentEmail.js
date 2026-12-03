export const paymentEmailTemplate = ({
  name = "Admin",
  orgName = "Organization",
  planName = "Subscription Plan",
  amount = 0,
  transactionId = "N/A",
  orderId = null,
  status = "completed",
  date = null,
  invoiceNumber = null,
  failureReason = null,
}) => {
  const isSuccess = status === "completed" || status === "success" || status === "PAID";
  const formattedDate = date
    ? new Date(date).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });

  const formattedAmount = Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });

  const headerTitle = isSuccess ? "Payment Successful" : "Payment Failed";
  const badgeBg = isSuccess ? "#d1fae5" : "#fee2e2";
  const badgeColor = isSuccess ? "#065f46" : "#991b1b";
  const accentColor = isSuccess ? "#059669" : "#dc2626";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${headerTitle}</title>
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
                ${headerTitle}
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
                ${
                  isSuccess
                    ? `We have successfully received your payment for <strong>${orgName}</strong>. Here are your transaction details:`
                    : `We regret to inform you that a recent payment attempt for <strong>${orgName}</strong> could not be processed.`
                }
              </p>
            </td>
          </tr>

          <!-- Payment Summary Card -->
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
                    <td style="padding:6px 0;color:#6b7280;">Amount:</td>
                    <td style="padding:6px 0;font-weight:bold;color:${accentColor};text-align:right;">₹${formattedAmount}</td>
                  </tr>
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Transaction ID:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;font-family:monospace;">${transactionId}</td>
                  </tr>
                  ${
                    orderId
                      ? `<tr>
                    <td style="padding:6px 0;color:#6b7280;">Order ID:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;font-family:monospace;">${orderId}</td>
                  </tr>`
                      : ""
                  }
                  ${
                    isSuccess && invoiceNumber
                      ? `<tr>
                    <td style="padding:6px 0;color:#6b7280;">Invoice Number:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;">${invoiceNumber}</td>
                  </tr>`
                      : ""
                  }
                  <tr>
                    <td style="padding:6px 0;color:#6b7280;">Date:</td>
                    <td style="padding:6px 0;font-weight:bold;text-align:right;">${formattedDate}</td>
                  </tr>
                  ${
                    !isSuccess && failureReason
                      ? `<tr>
                    <td style="padding:6px 0;color:#dc2626;">Reason:</td>
                    <td style="padding:6px 0;font-weight:bold;color:#dc2626;text-align:right;">${failureReason}</td>
                  </tr>`
                      : ""
                  }
                </table>
              </div>
            </td>
          </tr>

          <!-- Action Info -->
          <tr>
            <td>
              <p style="color:#4b5563;font-size:14px;line-height:1.6;margin:0 0 24px 0;">
                ${
                  isSuccess
                    ? `Thank you for choosing Law Suite. Your organization subscription is now active and up-to-date.`
                    : `Please review your payment details or try completing the payment again. If money was deducted, it will be refunded automatically by your bank according to standard billing policies.`
                }
              </p>
            </td>
          </tr>

          <!-- Support Footer -->
          <tr>
            <td style="text-align:center;padding-top:16px;border-top:1px solid #e5e7eb;">
              <p style="font-size:13px;color:#6b7280;margin:0 0 12px 0;">
                If you have any questions or need assistance, please contact Law Suite support.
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
