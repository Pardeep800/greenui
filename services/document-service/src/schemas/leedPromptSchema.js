const Joi = require("joi");

const sampleItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required().messages({
    "string.min": "Sample name must be at least 1 character long",
    "string.max": "Sample name must not exceed 100 characters",
    "any.required": "Sample name is required",
  }),
  url: Joi.string().uri().allow(null, "").optional().messages({
    "string.uri": "Sample URL must be a valid URI",
  }),
  text: Joi.string().allow(null, "").max(10000).optional().messages({
    "string.max": "Sample text must not exceed 10,000 characters",
  }),
});

const uploadPromptSchema = Joi.object({
  categoryCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(10)
    .pattern(/^[A-Z]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Category code must contain only uppercase letters",
      "string.min": "Category code must be at least 2 characters long",
      "string.max": "Category code must not exceed 10 characters",
    }),

  categoryName: Joi.string().trim().min(2).max(100).required().messages({
    "string.min": "Category name must be at least 2 characters long",
    "string.max": "Category name must not exceed 100 characters",
  }),

  creditCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(15)
    .pattern(/^[A-Z0-9]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Credit code must contain only uppercase letters and numbers",
      "string.min": "Credit code must be at least 2 characters long",
      "string.max": "Credit code must not exceed 15 characters",
    }),

  creditName: Joi.string().trim().min(2).max(200).required().messages({
    "string.min": "Credit name must be at least 2 characters long",
    "string.max": "Credit name must not exceed 200 characters",
  }),

  creditType: Joi.string().valid("pr", "cr").default("cr").optional().messages({
    "any.only":
      "Credit type must be either 'pr' (prerequisite) or 'cr' (credit)",
  }),

  creditPoints: Joi.number().integer().min(0).max(20).default(0).optional(),

  leedVersion: Joi.string()
    .trim()
    .lowercase()
    .valid("v4", "v4.1", "v5", "v5.1")
    .default("v4")
    .optional()
    .messages({
      "any.only": "LEED version must be one of: v4, v4.1, v5, v5.1",
    }),

  enabled: Joi.boolean().default(true).optional(),

  promptContent: Joi.string()
    .trim()
    .min(1)
    .max(10000)
    .when(Joi.ref("$hasFile"), {
      is: false,
      then: Joi.required(),
      otherwise: Joi.optional(),
    })
    .messages({
      "string.min": "Prompt content cannot be empty",
      "string.max": "Prompt content must not exceed 10,000 characters",
    }),

  samples: Joi.alternatives()
    .try(
      Joi.array().items(sampleItemSchema).max(50).messages({
        "array.max": "A maximum of 50 samples are allowed",
      }),
      Joi.string().custom((value, helpers) => {
        try {
          const parsed = JSON.parse(value);
          const { error, value: validated } = Joi.array()
            .items(sampleItemSchema)
            .max(50)
            .validate(parsed, { abortEarly: false });
          if (error) {
            throw error;
          }
          return validated;
        } catch (err) {
          return helpers.error("any.invalid", {
            message:
              err?.message ||
              "Invalid JSON format for samples. Expecting an array of sample objects",
          });
        }
      })
    )
    .optional()
    .default([]),

  isDefault: Joi.boolean().default(false).optional(),

  result: Joi.any().optional(),
});

const getPromptParamsSchema = Joi.object({
  categoryCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(10)
    .pattern(/^[A-Z]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Category code must contain only uppercase letters",
    }),

  creditCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(15)
    .pattern(/^[A-Z0-9]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Credit code must contain only uppercase letters and numbers",
    }),
});

const getUserPromptsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).optional(),

  limit: Joi.number().integer().min(1).max(100).default(10).optional(),

  categoryCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(10)
    .pattern(/^[A-Z]+$/)
    .optional()
    .messages({
      "string.pattern.base":
        "Category code must contain only uppercase letters",
    }),

  creditCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(15)
    .pattern(/^[A-Z0-9]+$/)
    .optional()
    .messages({
      "string.pattern.base":
        "Credit code must contain only uppercase letters and numbers",
    }),

  version: Joi.number().integer().min(1).optional().messages({
    "number.base": "Version must be a number",
    "number.integer": "Version must be an integer",
    "number.min": "Version must be at least 1",
  }),

  leedVersion: Joi.string()
    .trim()
    .lowercase()
    .valid("v4", "v4.1", "v5", "v5.1")
    .optional()
    .messages({
      "any.only": "LEED version must be one of: v4, v4.1, v5, v5.1",
    }),

  isDefault: Joi.string().valid("true", "false").optional(),
});

/**
 * Params schema for routes that include a numeric prompt version in path.
 * Ensures `version` is present and a positive integer.
 */
const getPromptVersionParamsSchema = Joi.object({
  categoryCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(10)
    .pattern(/^[A-Z]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Category code must contain only uppercase letters",
    }),

  creditCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(15)
    .pattern(/^[A-Z0-9]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Credit code must contain only uppercase letters and numbers",
    }),

  version: Joi.number().integer().min(1).required().messages({
    "number.base": "Version must be a number",
    "number.integer": "Version must be an integer",
    "number.min": "Version must be at least 1",
    "any.required": "Version parameter is required",
  }),
});

const getPromptVersionsQuerySchema = Joi.object({
  version: Joi.alternatives()
    .try(Joi.string().valid("default"), Joi.number().integer().min(1))
    .optional(),
  isDefault: Joi.string().valid("true", "false").optional(),
});

const apCommentSchema = Joi.object({
  creditCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(15)
    .pattern(/^[A-Z0-9]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Credit code must contain only uppercase letters and numbers",
      "string.min": "Credit code must be at least 2 characters long",
      "string.max": "Credit code must not exceed 15 characters",
    }),

  categoryCode: Joi.string()
    .trim()
    .uppercase()
    .min(2)
    .max(10)
    .pattern(/^[A-Z]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Category code must contain only uppercase letters",
      "string.min": "Category code must be at least 2 characters long",
      "string.max": "Category code must not exceed 10 characters",
    }),

  jobId: Joi.string().trim().min(1).max(100).required().messages({
    "string.min": "Job ID is required",
    "string.max": "Job ID must not exceed 100 characters",
  }),

  projectId: Joi.string().trim().min(1).max(100).required().messages({
    "string.min": "Project ID is required",
    "string.max": "Project ID must not exceed 100 characters",
  }),

  analysisStatus: Joi.string()
    .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
    .required()
    .messages({
      "any.only":
        "Analysis status must be one of: failed, points_not_achieved, retry_needed, enhancement",
      "any.required": "Analysis status is required",
    }),

  commentText: Joi.string().trim().min(10).max(5000).required().messages({
    "string.min": "Comment text must be at least 10 characters long",
    "string.max": "Comment text must not exceed 5,000 characters",
    "any.required": "Comment text is required",
  }),

  originalAnalysisData: Joi.string().optional().messages({
    "string.base": "Original analysis data must be a string",
  }),
});

const getAPCommentsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).optional(),
  limit: Joi.number().integer().min(1).max(100).default(10).optional(),
  status: Joi.string()
    .valid("failed", "points_not_achieved", "retry_needed", "enhancement")
    .optional(),
  userId: Joi.string().trim().optional(),
});

const updatePromptSchema = Joi.object({
  categoryName: Joi.string().trim().min(2).max(100).optional().messages({
    "string.min": "Category name must be at least 2 characters long",
    "string.max": "Category name must not exceed 100 characters",
  }),

  creditName: Joi.string().trim().min(2).max(200).optional().messages({
    "string.min": "Credit name must be at least 2 characters long",
    "string.max": "Credit name must not exceed 200 characters",
  }),

  creditType: Joi.string().valid("pr", "cr").optional().messages({
    "any.only":
      "Credit type must be either 'pr' (prerequisite) or 'cr' (credit)",
  }),

  creditPoints: Joi.number().integer().min(0).max(20).optional(),

  enabled: Joi.boolean().optional(),

  promptContent: Joi.string().trim().min(1).max(10000).required().messages({
    "string.min": "Prompt content cannot be empty",
    "string.max": "Prompt content must not exceed 10,000 characters",
    "any.required": "Prompt content is required",
  }),

  samples: Joi.alternatives()
    .try(
      Joi.array().items(sampleItemSchema).max(50).messages({
        "array.max": "A maximum of 50 samples are allowed",
      }),
      Joi.string().custom((value, helpers) => {
        try {
          const parsed = JSON.parse(value);
          const { error, value: validated } = Joi.array()
            .items(sampleItemSchema)
            .max(50)
            .validate(parsed, { abortEarly: false });

          if (error) {
            throw new Error(error.details.map((d) => d.message).join(", "));
          }
          return validated;
        } catch (parseError) {
          return helpers.error("string.custom", {
            message:
              "Samples must be valid JSON array or properly formatted array",
          });
        }
      })
    )
    .optional(),
});

module.exports = {
  uploadPromptSchema,
  getPromptParamsSchema,
  getUserPromptsQuerySchema,
  getPromptVersionParamsSchema,
  getPromptVersionsQuerySchema,
  apCommentSchema,
  getAPCommentsQuerySchema,
  updatePromptSchema,
};
