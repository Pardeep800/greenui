const Joi = require("joi");

const fileUrl = Joi.string().uri();
const perCreditBucket = Joi.object()
  .pattern(Joi.string(), fileUrl.required())
  .min(1);

const ocrExtractSchema = Joi.object({
  projectId: Joi.string().required(),
  files: Joi.object()
    .pattern(Joi.string(), Joi.alternatives().try(fileUrl.required(), perCreditBucket.required()))
    .required()
    .min(1),
  categories: Joi.array().items(Joi.string()).optional(),
  credits: Joi.array().items(Joi.string()).optional(),
  options: Joi.object({
    enable_summary: Joi.boolean().optional(),
  }).optional(),
});

const ocrStatusSchema = Joi.object({
  jobId: Joi.string().uuid().required(),
});

const ocrDocumentGenerationSchema = Joi.object({
  jobId: Joi.string().uuid().required(),
});

const ocrCancelSchema = Joi.object({
  jobId: Joi.string().uuid().required(),
});

const ocrHistorySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string()
    .valid("pending", "processing", "completed", "failed", "cancelled")
    .optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
});

const ocrProgressUpdateSchema = Joi.object({
  jobId: Joi.string().uuid().required(),
  status: Joi.string()
    .valid("pending", "processing", "completed", "failed", "cancelled")
    .required(),
  progress: Joi.object({
    percentage: Joi.number().min(0).max(100).required(),
    currentFile: Joi.string().optional(),
    totalFiles: Joi.number().integer().min(0).required(),
    processedFiles: Joi.number().integer().min(0).required(),
    estimatedTimeRemaining: Joi.number().integer().min(0).optional(),
  }).required(),
  result: Joi.object().optional(),
  error: Joi.object({
    code: Joi.string().required(),
    message: Joi.string().required(),
    details: Joi.object().optional(),
  }).optional(),
  metadata: Joi.object().optional(),
});

const sendDocumentsEmailSchema = Joi.object({
  jobId: Joi.string().required().messages({
    "string.empty": "Job ID is required",
    "any.required": "Job ID is required",
  }),
  to: Joi.alternatives().try(
    Joi.string().email(),
    Joi.array().items(Joi.string().email()).min(1)
  ).required().messages({
    "any.required": "Recipient email(s) are required",
    "alternatives.types": "Recipient must be a single email or array of emails",
    "string.email": "Invalid email format",
    "array.min": "At least one recipient email is required",
  }),
  cc: Joi.alternatives().try(
    Joi.string().email(),
    Joi.array().items(Joi.string().email())
  ).optional().default([]).messages({
    "alternatives.types": "CC must be a single email or array of emails",
    "string.email": "Invalid CC email format",
    "array.base": "CC emails must be an array",
  }),
  subject: Joi.string().trim().max(200).optional().default("Documents from Green AI Project").messages({
    "string.max": "Subject cannot exceed 200 characters",
  }),
  message: Joi.string().trim().max(1000).optional().default("Please find the attached documents from your Green AI project.").messages({
    "string.max": "Message cannot exceed 1000 characters",
  }),
});

module.exports = {
  ocrExtractSchema,
  ocrStatusSchema,
  ocrCancelSchema,
  ocrHistorySchema,
  ocrProgressUpdateSchema,
  ocrDocumentGenerationSchema,
  sendDocumentsEmailSchema,
};
