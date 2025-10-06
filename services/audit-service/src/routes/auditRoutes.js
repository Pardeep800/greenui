const express = require("express");
const auditController = require("../controllers/auditController");
const authenticate = require("../middleware/authenticate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();

router.use(createQuickAuditSetup("audit-service"));
router.use(authenticate);

router.get(
  "/logs",
  rateLimiter(
    "audit-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getLogs
);

router.get(
  "/stats",
  rateLimiter(
    "audit-stats",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getStats
);

router.get(
  "/security",
  rateLimiter(
    "security-events",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getSecurityEvents
);

router.get(
  "/errors",
  rateLimiter(
    "error-events",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getErrorEvents
);

router.get(
  "/users/:userId",
  rateLimiter(
    "user-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getUserLogs
);

router.get(
  "/services/:service",
  rateLimiter(
    "service-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getServiceLogs
);

router.get(
  "/search",
  rateLimiter(
    "search-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.searchLogs
);

// === NEW ENHANCED ROUTES  isko use karlo specific projects and organizations ke liye ===

// Project-specific audit logs
router.get(
  "/projects/:projectId",
  rateLimiter(
    "project-audit-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getProjectLogs
);

// Organization-specific audit logs
router.get(
  "/organizations/:organizationId",
  rateLimiter(
    "organization-audit-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getOrganizationLogs
);

// Document upload statistics
router.get(
  "/document-upload-stats",
  rateLimiter(
    "document-upload-stats",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getDocumentUploadStats
);

// Filtered logs with enhanced filtering
router.get(
  "/logs/filtered",
  rateLimiter(
    "filtered-audit-logs",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  auditController.getLogs
);

module.exports = router;
