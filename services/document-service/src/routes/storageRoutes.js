const express = require("express");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { projectStorageQuerySchema, sasTokenSchema, bulkSasTokenSchema } = require("../schemas/storageSchema");
const { getProjectStorage, generateSasToken, generateBulkSasTokens } = require("../controllers/storageController");
const authorize = require("../middleware/authorize");
const { validateQuery, validateBody } = require("../middleware/validate");
const { authenticate } = require("../middleware/authenticate");

const router = express.Router();

router.use(createQuickAuditSetup("document-service"));

router.get(
  "/:projectId/storage",
  rateLimiter(
    "get-project-storage",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authenticate,
  authorize("projects", "read"),
  validateQuery(projectStorageQuerySchema),
  getProjectStorage
);

router.post(
  "/:projectId/sas-token",
  rateLimiter(
    "generate-sas-token",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authenticate,
  authorize("projects", "read"),
  validateBody(sasTokenSchema),
  generateSasToken
);

router.post(
  "/:projectId/sas-tokens/bulk",
  rateLimiter(
    "generate-bulk-sas-tokens",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authenticate,
  authorize("projects", "read"),
  validateBody(bulkSasTokenSchema),
  generateBulkSasTokens
);

module.exports = router;
