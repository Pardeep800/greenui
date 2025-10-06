const express = require("express");
const dashboardController = require("../controllers/dashboardController");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const {
  getDashboardStatsSchema,
  getDashboardProjectsSchema,
} = require("../schemas/dashboardSchemas");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();

router.use(createQuickAuditSetup("dashboard-service"));

router.use(authenticate);

router.get(
  "/dashboard/stats",
  authenticate,
  rateLimiter(
    "dashboard-stats",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("dashboard", "read"),
  validate(getDashboardStatsSchema, "query"),
  dashboardController.getDashboardStats
);

router.get(
  "/dashboard/projects",
  authenticate,
  rateLimiter(
    "dashboard-projects",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("dashboard", "read"),
  validate(getDashboardProjectsSchema, "query"),
  dashboardController.getDashboardProjects
);

module.exports = router;
