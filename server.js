import http from "http";
import app from "./src/index.js";
import { initSocket } from "./src/config/socket.js";
import { processExpiredDocuments } from "./src/jobs/expiredDocumentCron.js";
import { processExpiredSubscriptions } from "./src/jobs/subscriptionExpiryCron.js";
import { processSubscriptionReminders } from "./src/jobs/subscriptionReminderCron.js";
import { processTaskReminders } from "./src/jobs/taskReminderCron.js";
import { processPendingPaymentReminders } from "./src/jobs/pendingPaymentReminderCron.js";
import { processHearingReminders } from "./src/jobs/hearingReminderCron.js";

const environment = process.env.NODE_ENV || "development";

const PORT =
  Number(process.env.PORT) ||
  (environment === "production" ? 8701 : 8703);

const startCronJobs = () => {
  // Run immediately when server starts
  processExpiredDocuments();
  processExpiredSubscriptions();
  processSubscriptionReminders();
  processTaskReminders();
  processPendingPaymentReminders();
  processHearingReminders();

  // Hourly background tasks
  setInterval(() => {
    processExpiredDocuments();
    processExpiredSubscriptions();
   processSubscriptionReminders();
    processPendingPaymentReminders();
    processHearingReminders();
  }, 3600000);

  // Task reminders every 15 minutes
  setInterval(() => {
    processTaskReminders();
  }, 900000);
};

// =====================================================
// HTTP SERVER
// SSL is handled by Nginx
// =====================================================

const server = http.createServer(app);

initSocket(server);

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `${environment.toUpperCase()} HTTP Server running on PORT: ${PORT}`
  );

  console.log(`Server: http://localhost:${PORT}`);

  if (environment === "production") {
    console.log("SSL is handled by Nginx");
  }

  startCronJobs();
});

// =====================================================
// ERROR HANDLING
// =====================================================

server.on("error", (error) => {
  console.error("Server error:", error);
});