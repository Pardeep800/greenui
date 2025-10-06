const express = require("express");
const controller = require("../controllers/leedTrackerController");
const authenticate = require("../middleware/authenticate");
const rateLimiter = require("../middleware/rateLimiter");
const validate = require("../middleware/validate");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();

router.use(createQuickAuditSetup("project-service"));
router.use(authenticate);

router.get(
    "/:projectId/leed-tracker",
    rateLimiter("get-leed-tracker", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    controller.getByProject
);

router.post(
    "/:projectId/leed-tracker/seed",
    rateLimiter("seed-leed-tracker", rateLimits.default.maxRequests, rateLimits.default.windowMs),
    controller.seedForProject
);

router.patch(
    "/:projectId/leed-tracker/credit",
    rateLimiter("update-tracker-credit", rateLimits.default.maxRequests, rateLimits.default.windowMs),
    controller.updateCredit
);

router.get(
    "/:projectId/leed-tracker/rfis",
    rateLimiter("get-project-rfis", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    controller.getProjectRFIs
);

router.get(
    "/:projectId/leed-tracker/meeting-notes",
    rateLimiter("get-project-meeting-notes", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    controller.getProjectMeetingNotes
);

router.patch(
    "/:projectId/leed-tracker/meeting-notes",
    rateLimiter("update-meeting-notes", rateLimits.default.maxRequests, rateLimits.default.windowMs),
    controller.updateMeetingNotes
);

module.exports = router;


