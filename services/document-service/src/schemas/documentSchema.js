const Joi = require("joi");

// Validation schemas
const uploadDocumentSchema = Joi.object({
  projectId: Joi.string().uuid().allow(null).required().messages({
    "string.uuid": "Project ID must be a valid UUID",
    "any.required": "Project ID is required",
  }),
  visibility: Joi.string()
    .valid("public", "private", "restricted", "confidential")
    .default("private"),
  allowedUsers: Joi.array().items(Joi.string().uuid()),
  overrideExisting: Joi.boolean().default(false),
  category: Joi.string().allow(""),
  credit: Joi.string().allow(""),
  subFolder: Joi.string().allow(""),
  folderPath: Joi.string().allow(""),
  folderType: Joi.string().allow(""),
});

const updateDocumentSchema = Joi.object({
  visibility: Joi.string().valid(
    "public",
    "private",
    "restricted",
    "confidential"
  ),
  allowedUsers: Joi.array().items(Joi.string().uuid()),
});

const updateDocumentWithFileSchema = Joi.object({
  projectId: Joi.string().uuid().allow(null),
  visibility: Joi.string().valid(
    "public",
    "private",
    "restricted",
    "confidential"
  ),
  allowedUsers: Joi.array().items(Joi.string().uuid()),
  confirmNameChange: Joi.boolean().default(false),
  overrideExisting: Joi.boolean().default(false),
  category: Joi.string().allow(""),
  credit: Joi.string().allow(""),
  subFolder: Joi.string().allow(""),
  folderPath: Joi.string().allow(""),
  folderType: Joi.string().allow(""),
});

const getDocumentsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  category: Joi.string().allow(""),
  credit: Joi.string().allow(""),
  subFolder: Joi.string().allow(""),
  folderPath: Joi.string().allow(""),
  folderType: Joi.string().allow(""),
  status: Joi.string()
    .valid(
      "uploaded",
      "processing",
      "processed",
      "verified",
      "rejected",
      "archived",
      "all"
    )
    .allow(""),
  projectId: Joi.string().uuid().allow(null, ""),
  organizationId: Joi.string().uuid().allow(null, ""),
  uploadedBy: Joi.string().uuid().allow(""),
  search: Joi.string().max(100).allow(""),
  startDate: Joi.date().allow(""),
  endDate: Joi.date().allow(""),
  sortBy: Joi.string()
    .valid("createdAt", "updatedAt", "originalName", "size", "status")
    .default("createdAt"),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
  includeVersions: Joi.string().valid("true", "false").default("false"),
  viewType: Joi.string().valid("table", "folder").default("table"),
  view: Joi.string().valid("list", "folder").default("list"),
  selection: Joi.string().valid("true", "false").default("false"), // Filter to show only uploaded files from "Upload" subfolders
}).options({ allowUnknown: true, stripUnknown: true });

const getArchivedDocumentsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  category: Joi.string().allow(""),
  folderType: Joi.string().allow(""),
  status: Joi.string()
    .valid(
      "uploaded",
      "processing",
      "processed",
      "verified",
      "rejected",
      "archived",
      "deleted",
      "all"
    )
    .allow(""),
  projectId: Joi.string().uuid().allow(null, ""),
  organizationId: Joi.string().uuid().allow(null, ""),
  uploadedBy: Joi.string().uuid().allow(""),
  search: Joi.string().max(100).allow(""),
  startDate: Joi.date().allow(""),
  endDate: Joi.date().allow(""),
  sortBy: Joi.string()
    .valid("createdAt", "updatedAt", "originalName", "size", "status")
    .default("createdAt"),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
  includeVersions: Joi.string().valid("true", "false").default("false"),
}).options({ allowUnknown: true, stripUnknown: true });

const documentIdSchema = Joi.object({
  documentId: Joi.string().uuid().required(),
});

const verifyDocumentSchema = Joi.object({
  score: Joi.number().min(0).max(100).required(),
  notes: Joi.string().max(1000),
});

const rejectDocumentSchema = Joi.object({
  reason: Joi.string().required().max(1000),
});

const getCategoriesSchema = Joi.object({
  esgPillar: Joi.string().valid(
    "environmental",
    "social",
    "governance",
    "nation"
  ),
});

const getStatsSchema = Joi.object({
  projectId: Joi.string().uuid().allow(null, ""),
});

// System upload schema - more lenient for generated documents
const systemUploadDocumentSchema = Joi.object({
  projectId: Joi.string().allow(null, "").optional(),
  visibility: Joi.string()
    .valid("public", "private", "restricted", "confidential")
    .default("private")
    .optional(),
  allowedUsers: Joi.array().items(Joi.string().uuid()).optional(),
  overrideExisting: Joi.boolean().default(true).optional(),
  category: Joi.string().allow("").optional(),
  credit: Joi.string().allow("").optional(),
  subFolder: Joi.string().allow("").optional(),
  folderPath: Joi.string().allow("").optional(),
  folderType: Joi.string().allow("").optional(),
}).unknown(true); // Allow unknown fields for system uploads

module.exports = {
  uploadDocumentSchema,
  systemUploadDocumentSchema,
  updateDocumentSchema,
  updateDocumentWithFileSchema,
  getDocumentsSchema,
  getArchivedDocumentsSchema,
  documentIdSchema,
  verifyDocumentSchema,
  rejectDocumentSchema,
  getCategoriesSchema,
  getStatsSchema,
};
