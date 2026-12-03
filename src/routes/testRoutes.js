import express from "express";
import {
  testForceExpireDocument,
  testSetSubscriptionExpiring,
  testTriggerHearingReminder,
} from "../controllers/testController.js";

const router = express.Router();

router.get("/expire-now/:id", testForceExpireDocument);
router.post("/trigger-subscription-reminder", testSetSubscriptionExpiring);
router.post("/trigger-hearing-reminder", testTriggerHearingReminder);
router.post("/trigger-hearing-reminder/:id", testTriggerHearingReminder);
router.get("/trigger-hearing-reminder", testTriggerHearingReminder);
router.get("/trigger-hearing-reminder/:id", testTriggerHearingReminder);

export default router;
