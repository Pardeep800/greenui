const Joi = require("joi");

const ocrExtractSchema = Joi.object({
  projectId: Joi.string().uuid().required().messages({
    "string.guid": "Project ID must be a valid UUID",
    "any.required": "Project ID is required",
  }),

  files: Joi.object()
    .pattern(
      Joi.string(),
      Joi.object().pattern(Joi.string(), Joi.string().uri().required())
    )
    .required()
    .messages({
      "any.required": "Files object is required",
      "object.base":
        "Files must be an object with credit -> filename -> URL mapping",
    }),

  credits: Joi.array()
    .items(Joi.string().required())
    .min(1)
    .required()
    .messages({
      "array.min": "At least one credit must be specified",
      "any.required": "Credits array is required",
    }),

  options: Joi.object({
    enable_summary: Joi.boolean().default(true),
    fast_processing: Joi.boolean().default(false),
    detailed_analysis: Joi.boolean().default(true),
    enable_image_extraction: Joi.boolean().default(true),
  }).default({}),

  // Enhanced fields for AP comments integration (optional)
  apProfessionalComments: Joi.array()
    .items(
      Joi.object({
        commentText: Joi.string().required(),
        analysisStatus: Joi.string()
          .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
          .required(),
        userName: Joi.string().required(),
        createdAt: Joi.string().isoDate().required(),
        files: Joi.array()
          .items(
            Joi.object({
              fileName: Joi.string().required(),
              fileUrl: Joi.string().uri().required(),
            })
          )
          .default([]),
      })
    )
    .default([]),

  enhancementFlags: Joi.object({
    useAPComments: Joi.boolean().default(true),
    retryWithEnhancedPrompts: Joi.boolean().default(true),
    focusOnFailedCriteria: Joi.boolean().default(true),
  }).default({}),

  originalJobId: Joi.string().uuid().optional().messages({
    "string.guid": "Original Job ID must be a valid UUID",
  }),
});

const ocrStatusSchema = Joi.object({
  jobId: Joi.string().uuid().required().messages({
    "string.guid": "Job ID must be a valid UUID",
    "any.required": "Job ID is required",
  }),
});

const ocrCancelSchema = Joi.object({
  jobId: Joi.string().uuid().required().messages({
    "string.guid": "Job ID must be a valid UUID",
    "any.required": "Job ID is required",
  }),
});

const enhancedOcrExtractSchema = Joi.object({
  projectId: Joi.string().uuid().required().messages({
    "string.guid": "Project ID must be a valid UUID",
    "any.required": "Project ID is required",
  }),

  files: Joi.object()
    .pattern(
      Joi.string(),
      Joi.object().pattern(Joi.string(), Joi.string().uri().required())
    )
    .required()
    .messages({
      "any.required": "Files object is required",
      "object.base":
        "Files must be an object with credit -> filename -> URL mapping",
    }),

  credits: Joi.array()
    .items(Joi.string().required())
    .min(1)
    .required()
    .messages({
      "array.min": "At least one credit must be specified",
      "any.required": "Credits array is required",
    }),

  options: Joi.object({
    enable_summary: Joi.boolean().default(true),
    fast_processing: Joi.boolean().default(false),
    detailed_analysis: Joi.boolean().default(true),
    enable_image_extraction: Joi.boolean().default(true),
  }).default({}),

  // Enhanced fields for AP comments integration
  apProfessionalComments: Joi.array()
    .items(
      Joi.object({
        commentText: Joi.string().required(),
        analysisStatus: Joi.string()
          .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
          .required(),
        userName: Joi.string().required(),
        createdAt: Joi.string().isoDate().required(),
        files: Joi.array()
          .items(
            Joi.object({
              fileName: Joi.string().required(),
              fileUrl: Joi.string().uri().required(),
            })
          )
          .default([]),
      })
    )
    .default([]),

  enhancementFlags: Joi.object({
    useAPComments: Joi.boolean().default(true),
    retryWithEnhancedPrompts: Joi.boolean().default(true),
    focusOnFailedCriteria: Joi.boolean().default(true),
  }).default({}),

  originalJobId: Joi.string().uuid().optional().messages({
    "string.guid": "Original Job ID must be a valid UUID",
  }),
});

const sendDocumentsEmailSchema = Joi.object({
  jobId: Joi.string().uuid().required().messages({
    "string.guid": "Job ID must be a valid UUID",
    "any.required": "Job ID is required",
  }),

  to: Joi.alternatives()
    .try(
      Joi.string().email().required(),
      Joi.array().items(Joi.string().email().required()).min(1).required()
    )
    .required()
    .messages({
      "alternatives.match": "To field must be a valid email or array of emails",
      "any.required": "To field is required",
    }),

  cc: Joi.alternatives()
    .try(Joi.string().email(), Joi.array().items(Joi.string().email()))
    .optional()
    .default([])
    .messages({
      "alternatives.match": "CC field must be a valid email or array of emails",
    }),

  subject: Joi.string().min(1).max(255).required().messages({
    "string.min": "Subject must not be empty",
    "string.max": "Subject must not exceed 255 characters",
    "any.required": "Subject is required",
  }),

  message: Joi.string().max(5000).optional().allow("").messages({
    "string.max": "Message must not exceed 5000 characters",
  }),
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

module.exports = {
  ocrExtractSchema,
  ocrStatusSchema,
  ocrCancelSchema,
  enhancedOcrExtractSchema,
  sendDocumentsEmailSchema,
  ocrHistorySchema,
};
