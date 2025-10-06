const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const controller = require("../controllers/meetingNoteController");
const {
    createMeetingNoteSchema,
    updateMeetingNoteSchema,
    listMeetingNotesSchema,
} = require("../schemas/meetingNoteSchemas");

const router = express.Router();
router.use(createQuickAuditSetup("project-service"));
router.use(authenticate);


router.get(
    "/meeting-notes/test",
    rateLimiter("test-meeting-notes", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    (req, res) => {
        res.status(200).json({ status: "ok" });
    }
);


router.post(
    "/meeting-notes",
    rateLimiter("create-meeting-note", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "update"),
    validate(createMeetingNoteSchema),
    (req, res, next) => {
        req.body.projectId = req.body.projectId;
        controller.create(req, res, next);
    }
);

router.get(
    "/meeting-notes",
    rateLimiter("list-meeting-notes", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "read"),
    validate(listMeetingNotesSchema, "query"),
    controller.list
);

router.get(
    "/meeting-notes/:noteId",
    rateLimiter("get-meeting-note", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "read"),
    controller.getById
);

router.put(
    "/meeting-notes/:noteId",
    authorize("projects", "update"),
    validate(updateMeetingNoteSchema),
    controller.update
);

router.delete(
    "/meeting-notes/:noteId",
    authorize("projects", "delete"),
    controller.remove
);

module.exports = router;

