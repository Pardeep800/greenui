const express = require("express");
const Joi = require("joi");
const documentController = require("../controllers/documentController");
const { authenticate, optionalAuth } = require("../middleware/authenticate");
const {
  validate,
  validateQuery,
  validateParams,
  validateFileUpload,
  validateProjectAccess,
  validateDocumentAccess,
  parseFormJsonFields,
} = require("../middleware/validate");
const uploadMiddleware = require("../middleware/upload");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const {
  documentIdSchema,
  uploadDocumentSchema,
  systemUploadDocumentSchema,
  updateDocumentWithFileSchema,
  getDocumentsSchema,
  getArchivedDocumentsSchema,
} = require("../schemas/documentSchema");
const Logger = require("@leed-ai/logger");

const router = express.Router();

router.use(createQuickAuditSetup("document-service"));
console.log("document-service");

router.get(
  "/leed-structure",

  authenticate,
  rateLimiter(
    "leed-structure",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  documentController.getLeedStructure
);

router.get(
  "/project/:projectId/folder-structure",
  authenticate,
  rateLimiter(
    "document-folder-structure",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validateProjectAccess(),
  documentController.getProjectFolderStructure
);

router.post(
  "/upload",
  authenticate,
  rateLimiter(
    "document-upload",
    rateLimits.upload.maxRequests,
    rateLimits.upload.windowMs
  ),
  uploadMiddleware.single("file"),
  parseFormJsonFields(["metadata"]),
  validate(uploadDocumentSchema),
  validateProjectAccess(),
  validateFileUpload({
    required: true,
    maxSize:
      parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024,
    allowedTypes: [
      "pdf",
      "doc",
      "docx",
      "xlsx",
      "xls",
      "xlsm",
      "jpg",
      "jpeg",
      "png",
      "txt",
      "csv",
    ],
  }),
  documentController.uploadDocument
);

router.post(
  "/upload-multiple",
  authenticate,
  rateLimiter(
    "document-upload-multiple",
    rateLimits.upload.maxRequests * 3,
    rateLimits.upload.windowMs
  ),
  uploadMiddleware.multiple("files", 100),
  parseFormJsonFields(["metadata"]),
  validate(uploadDocumentSchema),
  validateProjectAccess(),
  validateFileUpload({
    required: true,
    maxSize:
      parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024,
    allowedTypes: [
      "pdf",
      "doc",
      "docx",
      "xlsx",
      "xls",
      "xlsm",
      "xlsm",
      "jpg",
      "jpeg",
      "png",
      "txt",
      "csv",
      "txt",
      "ppt",
      "pptx",
      "csv",
    ],
  }),
  documentController.uploadMultipleDocuments
);

// System upload endpoint for generated documents (bypasses rate limits)
router.post(
  "/system-upload",
  authenticate,
  // No rate limiter for system uploads
  uploadMiddleware.multiple("files", 100),
  parseFormJsonFields(["metadata"]),
  validate(uploadDocumentSchema),
  validateProjectAccess(),
  validateFileUpload({
    required: true,
    maxSize:
      parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024,
    allowedTypes: [
      "pdf",
      "doc",
      "docx",
      "xlsx",
      "xls",
      "xlsm",
      "xlsm",
      "jpg",
      "jpeg",
      "png",
      "txt",
      "csv",
      "txt",
      "ppt",
      "pptx",
      "csv",
    ],
  }),
  documentController.uploadSystemMultipleDocuments
);

router.get(
  "/archival-stats",
  authenticate,
  rateLimiter(
    "document-archival-stats",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateQuery(
    Joi.object({
      timeframe: Joi.string().valid("7d", "30d", "90d", "1y").default("30d"),
    })
  ),
  documentController.getArchivalStatistics
);

router.get(
  "/project/:projectId",
  authenticate,
  rateLimiter(
    "document-list-project",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validateQuery(getDocumentsSchema),
  validateProjectAccess(),
  documentController.listProjectDocuments
);
router.get(
  "/project/:projectId/archived-documents",
  authenticate,
  rateLimiter(
    "document-list-archived",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validateQuery(getArchivedDocumentsSchema),
  validateProjectAccess(),
  documentController.listArchivedDocuments
);

router.post(
  "/project/:projectId/archive",
  authenticate,
  rateLimiter(
    "document-archive-project",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validate(
    Joi.object({
      force: Joi.boolean().default(false),
    })
  ),
  validateProjectAccess(),
  documentController.archiveProjectDocuments
);

router.get(
  "/project/:projectId/storage-stats",
  authenticate,
  rateLimiter(
    "document-storage-stats",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validateProjectAccess(),
  documentController.getStorageStatistics
);

router.get(
  "/documents",
  authenticate,
  rateLimiter(
    "document-list-user",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateQuery(getDocumentsSchema),
  documentController.listUserDocuments
);

router.get(
  "/documentId/:documentId",
  rateLimiter(
    "document-get",
    rateLimits.default.maxRequests,
    rateLimits.default.windowMs
  ),
  validateParams(documentIdSchema),
  optionalAuth,
  validateDocumentAccess("read"),
  documentController.getDocument
);

router.get(
  "/:documentId/download",
  rateLimiter(
    "document-download",
    rateLimits.download.maxRequests,
    rateLimits.download.windowMs
  ),
  validateParams(documentIdSchema),
  optionalAuth,
  validateDocumentAccess("download"),
  documentController.downloadDocument
);

router.put(
  "/:documentId",
  authenticate,
  rateLimiter(
    "document-update",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(documentIdSchema),
  uploadMiddleware.single("file"),
  parseFormJsonFields(["metadata"]),
  validate(updateDocumentWithFileSchema),
  validateDocumentAccess("update"),
  validateFileUpload({
    required: false,
    maxSize:
      parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024,
    allowedTypes: [
      "pdf",
      "doc",
      "docx",
      "xlsx",
      "xls",
      "xlsm",
      "jpg",
      "jpeg",
      "png",
      "txt",
      "csv",
    ],
  }),
  documentController.updateDocument
);

// delete multiple documents
router.delete(
  "/delete-multiple",
  authenticate,
  rateLimiter(
    "document-delete-multiple",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(
    Joi.object({
      documentIds: Joi.array().items(Joi.string().required()).min(1).required(),
    })
  ),
  documentController.deleteMultipleDocuments
);

router.delete(
  "/:documentId",
  authenticate,
  rateLimiter(
    "document-delete",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(documentIdSchema),
  validateDocumentAccess("delete"),
  documentController.deleteDocument
);

router.get(
  "/:documentId/versions",
  authenticate,
  rateLimiter(
    "document-versions",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateParams(documentIdSchema),
  validateDocumentAccess("read"),
  documentController.getDocumentVersions
);

// AP Professional Comments routes
router.post(
  "/leed/prompts/ap-comments",
  authenticate,
  rateLimiter(
    "document-ap-comments",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  // Use optional multiple upload for AP comments (files are optional)
  uploadMiddleware.optionalMultiple("commentFiles", 10),
  parseFormJsonFields(["originalAnalysisData"]),
  validate(
    Joi.object({
      creditCode: Joi.string().required(),
      categoryCode: Joi.string().required(),
      jobId: Joi.string().required(),
      projectId: Joi.string().required(),
      analysisStatus: Joi.string()
        .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
        .required(),
      commentText: Joi.string().required(),
      originalAnalysisData: Joi.object().optional(),
    })
  ),
  validateProjectAccess(),
  documentController.submitAPComment
);

router.get(
  "/leed/prompts/ap-comments",
  authenticate,
  rateLimiter(
    "document-get-ap-comments",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  validateQuery(
    Joi.object({
      projectId: Joi.string().required(),
      page: Joi.number().integer().min(1).default(1),
      limit: Joi.number().integer().min(1).max(100).default(10),
      creditCode: Joi.string().optional(),
      categoryCode: Joi.string().optional(),
      analysisStatus: Joi.string()
        .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
        .optional(),
    })
  ),
  validateProjectAccess(),
  documentController.getAPComments
);

// delete deleteAPCommentsByProject
router.delete(
  "/leed/prompts/ap-comments/:projectId",
  authenticate,
  rateLimiter(
    "document-delete-ap-comments",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validateParams(
    Joi.object({
      projectId: Joi.string().required(),
    })
  ),
  validateProjectAccess(),
  documentController.deleteAPCommentsByProject
);

// curl sample for deleteAPCommentsByProject

router.use((error, req, res, next) => {
  if (
    error.name === "CastError" &&
    (error.path === "_id" || error.path === "documentId")
  ) {
    return res.status(400).json({
      success: false,
      error: {
        message: "Invalid document ID format",
        code: "INVALID_ID",
      },
    });
  }
  next(error);
});

module.exports = router;
