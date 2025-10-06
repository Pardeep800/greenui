const express = require("express");
const leedPromptController = require("../controllers/leedPromptController");
const { authenticate } = require("../middleware/authenticate");
const {
  validate,
  validateParams,
  validateQuery,
} = require("../middleware/validate");
const conditionalUpload = require("../middleware/conditionalUpload");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const {
  uploadPromptSchema,
  getPromptParamsSchema,
  getUserPromptsQuerySchema,
  getPromptVersionParamsSchema,
  getPromptVersionsQuerySchema,
  apCommentSchema,
  getAPCommentsQuerySchema,
  updatePromptSchema,
} = require("../schemas/leedPromptSchema");

const router = express.Router();

router.use(createQuickAuditSetup("document-service"));

router.post(
  "/prompts",
  authenticate,
  rateLimiter(
    "leed-prompt-upload",
    rateLimits.upload.maxRequests,
    rateLimits.upload.windowMs
  ),
  conditionalUpload(
    [
      { name: "file", maxCount: 1 },
      { name: "inputFiles", maxCount: 10 },
    ],
    "file"
  ),
  validate(uploadPromptSchema),
  leedPromptController.uploadPrompt
);

router.get(
  "/prompts/:categoryCode/:creditCode",
  authenticate,
  rateLimiter(
    "leed-prompt-get",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(getPromptParamsSchema),
  leedPromptController.getPrompt
);

router.put(
  "/prompts/:categoryCode/:creditCode/:version/default",
  authenticate,
  rateLimiter(
    "leed-prompt-set-default",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(getPromptVersionParamsSchema),
  leedPromptController.setDefaultPrompt
);

router.put(
  "/prompts/:categoryCode/:creditCode/:version",
  authenticate,
  rateLimiter(
    "leed-prompt-update",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(getPromptVersionParamsSchema),
  validate(updatePromptSchema),
  leedPromptController.updatePrompt
);

router.delete(
  "/prompts/:categoryCode/:creditCode/:version",
  authenticate,
  rateLimiter(
    "leed-prompt-delete",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(getPromptVersionParamsSchema),
  leedPromptController.deletePrompt
);

router.get(
  "/prompts",
  authenticate,
  rateLimiter(
    "leed-prompts-list",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateQuery(getUserPromptsQuerySchema),
  leedPromptController.getAllPromptsForCredit
);

router.get(
  "/prompts/:categoryCode/:creditCode/versions",
  // authenticate,
  rateLimiter(
    "leed-prompt-versions",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(getPromptParamsSchema),
  validateQuery(getPromptVersionsQuerySchema),
  leedPromptController.getPromptVersionHistory
);

router.get(
  "/prompts/:categoryCode/:creditCode/:version",
  authenticate,
  rateLimiter(
    "leed-prompt-versions-specific",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(getPromptVersionParamsSchema),
  leedPromptController.getPromptVersionHistory
);

// AP Comments endpoints
router.post(
  "/prompts/ap-comments",
  authenticate,
  rateLimiter(
    "leed-ap-comments",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  conditionalUpload([{ name: "commentFiles", maxCount: 5 }], "commentFiles"),
  validate(apCommentSchema),
  leedPromptController.addAPComment
);

router.get(
  "/prompts/:categoryCode/:creditCode/ap-comments",
  authenticate,
  rateLimiter(
    "leed-get-ap-comments",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  // validateParams(getPromptParamsSchema),
  // validateQuery(getAPCommentsQuerySchema),
  leedPromptController.getAPComments
);

module.exports = router;
