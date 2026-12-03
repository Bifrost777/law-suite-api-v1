import express from "express";
import { Router } from "express";
import {
  createCase,
  getCases,
  getCase,
  updateCase,
  deleteCase,
  addCaseDocument,
  addCaseHearing,
  getCaseHearings,
  getCaseHearingById,
  updateCaseHearing,
  deleteCaseHearing,
  getCaseDocuments,
  getDocumentVersions,
  createCaseNote,
  getCaseNotes,
  getCaseHistory,
  getCaseHistorySummary,
  getCaseTasks,
  getCaseTask,
  addCaseMembers,
  getCaseMembers,
  getCaseMemberById,
  deleteCaseMember,
  updateCaseStatus,
  getCaseStatusHistory,
  getCaseTimeEntries,
  createCaseMilestone,
  getCaseMilestoneById,
  updateCaseMilestone,
  deleteCaseMilestone,
  completeCaseMilestone,
  reopenCaseMilestone,
  reorderCaseMilestones,
  getCaseMilestones,
  getCaseReport,
} from "../controllers/caseController.js";
import { authorizeUserPermissions } from "../middleware/permissionsMiddleware.js";
import { rateLimitMiddleware } from "../middleware/rateLimit.js";
import { upload } from "../config/uploadConfig.js";

const router = Router();

router.get("/", authorizeUserPermissions("view-case"), getCases);
router.post("/", authorizeUserPermissions("create-case"), createCase);

router.post("/hearings",authorizeUserPermissions("create-hearing"),addCaseHearing);
router.post("/documents",authorizeUserPermissions("create-document"),upload.single("file"),addCaseDocument);

router.get("/members/:id",authorizeUserPermissions("view-case-member"),getCaseMemberById);
router.delete("/members/:id",authorizeUserPermissions("delete-case-member"),deleteCaseMember);

router.get("/documents/versions/:id",authorizeUserPermissions("view-version"),getDocumentVersions);

router.get("/hearings/:id",authorizeUserPermissions("view-hearing"),getCaseHearingById);
router.delete("/hearings/:id",authorizeUserPermissions("delete-hearing"),deleteCaseHearing);
router.post("/notes/:id",authorizeUserPermissions("create-task-note"),createCaseNote);
router.get("/notes/:id",authorizeUserPermissions("view-task-note"),getCaseNotes);

router.get("/milestones/:milestoneId", authorizeUserPermissions("view-case-milestone"), getCaseMilestoneById);
router.put("/milestones/:milestoneId",authorizeUserPermissions("update-case-milestone"),updateCaseMilestone);
router.delete("/milestones/:milestoneId",authorizeUserPermissions("delete-case-milestone"),deleteCaseMilestone);
router.patch("/milestones/:milestoneId/complete",authorizeUserPermissions("complete-case-milestone"),completeCaseMilestone);
router.patch("/milestones/:milestoneId/reopen",authorizeUserPermissions("reopen-case-milestone"),reopenCaseMilestone);

router.patch("/milestones/:milestoneId/reorder",authorizeUserPermissions("reorder-case-milestone"),reorderCaseMilestones);





router.get("/:id/history/summary",authorizeUserPermissions("view-case-history"),getCaseHistorySummary);

router.get("/:caseId/documents",authorizeUserPermissions("view-document"),getCaseDocuments);
router.get("/:caseId/tasks",authorizeUserPermissions("view-task"),getCaseTasks);

router.put("/:caseId/hearings/:id",authorizeUserPermissions("update-hearing"),updateCaseHearing);
router.get("/:caseId/tasks/:id",authorizeUserPermissions("view-task"),getCaseTask);

router.post("/:id/members",authorizeUserPermissions("create-case-member"),addCaseMembers);
router.get("/:id/members",authorizeUserPermissions("view-case-member"),getCaseMembers);
router.patch("/:id/status",authorizeUserPermissions("view-case-status"),updateCaseStatus);
router.get("/:id/hearings",authorizeUserPermissions("view-hearing"),getCaseHearings);
router.get("/:id/history",authorizeUserPermissions("view-case-history"),getCaseHistory);
router.get("/:id/status-history",authorizeUserPermissions("view-case-status"),getCaseStatusHistory);
router.get("/:id/time-entries",authorizeUserPermissions("view-case-time-entries"),getCaseTimeEntries);


router.patch("/:caseId/milestones/reorder",authorizeUserPermissions("update-case-milestone"),reorderCaseMilestones);
router.get("/:caseId/milestones",authorizeUserPermissions("view-case-milestone"),getCaseMilestones);
router.post("/:caseId/milestones",authorizeUserPermissions("create-case-milestone"),createCaseMilestone);


router.put("/:id", authorizeUserPermissions("update-case"), updateCase);
router.delete("/:id", authorizeUserPermissions("delete-case"), deleteCase);
router.get("/:id/report", authorizeUserPermissions("view-case"), getCaseReport);
router.get("/:id", authorizeUserPermissions("view-case"), getCase);

export default router;
