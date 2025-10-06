const express = require("express");
const ocrController = require("../controllers/ocrController");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const {
  ocrExtractSchema,
  ocrStatusSchema,
  ocrCancelSchema,
  ocrDocumentGenerationSchema,
  sendDocumentsEmailSchema,
  ocrHistorySchema,
} = require("../schemas/ocrSchemas");

const router = express.Router();

router.use(createQuickAuditSetup("project-service"));
router.use(authenticate);

////// We dont need this OCR file right now because we have another service for OCR
////// wil remove this later, just need to take reference from here for ocr-service

// router.post(
//   "/extract",
//   rateLimiter(
//     "ocr-extract",
//     rateLimits.upload.maxRequests,
//     rateLimits.upload.windowMs
//   ),
//   authorize("projects", "update"),
//   validate(ocrExtractSchema),
//   ocrController.extractDocuments.bind(ocrController)
// );

// router.post(
//   "/generate-documents/:jobId",
//   rateLimiter(
//     "ocr-generate-documents",
//     rateLimits.upload.maxRequests,
//     rateLimits.upload.windowMs
//   ),
//   authorize("projects", "update"),
//   validate(ocrDocumentGenerationSchema, "params"),
//   ocrController.generateDocuments.bind(ocrController)
// );

// router.get(
//   "/status/:jobId",
//   rateLimiter(
//     "ocr-status",
//     rateLimits.user.maxRequests,
//     rateLimits.user.windowMs
//   ),
//   authorize("projects", "read"),
//   validate(ocrStatusSchema, "params"),
//   ocrController.getExtractionStatus.bind(ocrController)
// );

// router.delete(
//   "/cancel/:jobId",
//   rateLimiter(
//     "ocr-cancel",
//     rateLimits.basic.maxRequests,
//     rateLimits.basic.windowMs
//   ),
//   authorize("projects", "update"),
//   validate(ocrCancelSchema, "params"),
//   ocrController.cancelExtraction.bind(ocrController)
// );

// router.get(
//   "/stream/:jobId",
//   rateLimiter(
//     "ocr-stream",
//     rateLimits.realtime.maxRequests,
//     rateLimits.realtime.windowMs
//   ),
//   authorize("projects", "read"),
//   ocrController.streamExtractionProgress.bind(ocrController)
// );

router.post(
  "/send-documents",
  rateLimiter(
    "send-documents-email",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  validate(sendDocumentsEmailSchema, "body"),
  ocrController.sendDocumentsEmail.bind(ocrController)
);

router.get(
  "/get-scorecard/:projectId",
  rateLimiter(
    "get-scorecard",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.getScorecardByProject.bind(ocrController)
);

router.get(
  "/get-scorecard-status/:projectId",
  rateLimiter(
    "get-scorecard-status",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.getScorecardStatus.bind(ocrController)
);

router.post(
  "/create-scorecard",
  rateLimiter(
    "create-scorecard",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "update"),
  ocrController.createScorecardAPi.bind(ocrController)
);

router.get(
  "/:projectId/history",
  rateLimiter(
    "ocr-history",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  validate(ocrHistorySchema),
  ocrController.getProjectOcrHistory.bind(ocrController)
);
router.get(
  "/submissions",
  rateLimiter(
    "ocr-submissions",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.getSubmissionsByProject.bind(ocrController)
);

router.post(
  "/submissions",
  rateLimiter(
    "ocr-submissions",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.createSubmission.bind(ocrController)
);

module.exports = router;
