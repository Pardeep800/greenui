const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const controller = require("../controllers/rfiController");
const {
    createRFISchema,
    updateRFISchema,
    listRFISchema,
} = require("../schemas/rfiSchemas");

const router = express.Router();
router.use(createQuickAuditSetup("project-service"));
router.use(authenticate);

router.get(
    "/rfis/test",
    rateLimiter("test-rfis", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    (req, res) => {
        res.status(200).json({ status: "ok" });
    }
);

router.post(
    "/rfis",
    rateLimiter("create-rfi", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "update"),
    validate(createRFISchema),
    controller.create
);

router.get(
    "/rfis",
    rateLimiter("list-rfis", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "read"),
    validate(listRFISchema, "query"),
    controller.list
);

router.get(
    "/rfis/:rfiId",
    rateLimiter("get-rfi", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "read"),
    controller.getById
);

router.put(
    "/rfis/:rfiId",
    rateLimiter("update-rfi", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "update"),
    validate(updateRFISchema),
    controller.update
);

router.delete(
    "/rfis/:rfiId",
    rateLimiter("delete-rfi", rateLimits.basic.maxRequests, rateLimits.basic.windowMs),
    authorize("projects", "delete"),
    controller.remove
);

module.exports = router;
