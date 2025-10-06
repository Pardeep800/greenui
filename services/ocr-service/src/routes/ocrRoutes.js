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
  enhancedOcrExtractSchema,
  sendDocumentsEmailSchema,
  ocrHistorySchema,
} = require("../schemas/ocrSchemas");

const router = express.Router();

router.use(createQuickAuditSetup("ocr-service"));
router.use(authenticate);

router.post(
  "/extract",
  rateLimiter(
    "ocr-extract",
    rateLimits.user.maxRequests * 3,
    rateLimits.user.windowMs
  ),
  authorize("projects", "update"),
  validate(ocrExtractSchema),
  ocrController.extractDocuments.bind(ocrController)
);

// Enhanced extraction with AP comments
router.post(
  "/extract-enhanced",
  rateLimiter(
    "ocr-extract-enhanced",
    rateLimits.user.maxRequests * 2,
    rateLimits.user.windowMs
  ),
  authorize("projects", "update"),
  validate(enhancedOcrExtractSchema),
  ocrController.extractDocuments.bind(ocrController)
);

router.get(
  "/status/:jobId",
  rateLimiter(
    "ocr-status",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  validate(ocrStatusSchema, "params"),
  ocrController.getExtractionStatus.bind(ocrController)
);

// Cancel ongoing OCR extraction
router.delete(
  "/cancel/:jobId",
  rateLimiter(
    "ocr-cancel",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "update"),
  validate(ocrCancelSchema, "params"),
  ocrController.cancelExtraction.bind(ocrController)
);

router.get(
  "/stream/:jobId",
  rateLimiter(
    "ocr-stream",
    rateLimits.realtime.maxRequests,
    rateLimits.realtime.windowMs
  ),
  authorize("projects", "read"),
  ocrController.streamExtractionProgress.bind(ocrController)
);

router.post(
  "/generate-documents/:jobId",
  rateLimiter(
    "ocr-generate-docs",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "update"),
  validate(ocrStatusSchema, "params"), // Reuse jobId validation
  ocrController.generateDocuments.bind(ocrController)
);

// Alternative endpoint with explicit project ID
router.post(
  "/:projectId/generate-documents/:jobId",
  rateLimiter(
    "ocr-generate-docs",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "update"),
  validate(ocrStatusSchema, "params"), // Reuse jobId validation
  ocrController.generateDocuments.bind(ocrController)
);

// Document download endpoint
router.get(
  "/download-document/:jobId/:creditKey/:docType/:filename",
  rateLimiter(
    "ocr-download-doc",
    rateLimits.user.maxRequests * 3, // Allow more downloads
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.downloadDocument.bind(ocrController)
);

// PDF download endpoint with SAS token support
router.get(
  "/download-pdf/:jobId/:creditKey/:docType/:filename",
  rateLimiter(
    "ocr-download-pdf",
    rateLimits.user.maxRequests * 3, // Allow more downloads
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  ocrController.downloadPDF.bind(ocrController)
);

// Send documents via email endpoint
router.post(
  "/send-documents",
  rateLimiter(
    "ocr-send-documents",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  validate(sendDocumentsEmailSchema),
  ocrController.sendDocumentsEmail.bind(ocrController)
);

// Status endpoint to check service health and API key status
router.get(
  "/service-status",
  rateLimiter(
    "ocr-service-status",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  ocrController.getServiceStatus.bind(ocrController)
);

// Get OCR job history for a project
router.get(
  "/history/:projectId",
  rateLimiter(
    "ocr-history",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  authorize("projects", "read"),
  validate(ocrHistorySchema, "query"),
  ocrController.getOcrHistory.bind(ocrController)
);

module.exports = router;
