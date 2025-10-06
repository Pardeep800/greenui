const Joi = require("joi");

// Valid stages enum
const validStages = [
  "concept",
  "schematic",
  "detailed",
  "construction",
  "design",
];

// Credit schema
const creditSchema = Joi.object({
  creditName: Joi.string().trim().required().messages({
    "string.empty": "Credit name is required",
    "any.required": "Credit name is required",
  }),
  points: Joi.number().min(0).max(100).optional().messages({
    "number.base": "Points must be a number",
    "number.min": "Points must be at least 0",
    "number.max": "Points cannot exceed 100",
  }),
  stage: Joi.string()
    .valid(...validStages)
    .required()
    .messages({
      "any.only": `Stage must be one of: ${validStages.join(", ")}`,
      "any.required": "Stage is required",
    }),
  applicableFor: Joi.string().optional(),
});

// Category validation schemas
const categoryValidation = {
  // Create category
  createCategory: Joi.object({
    categoryName: Joi.string().trim().required().messages({
      "string.empty": "Category name is required",
      "any.required": "Category name is required",
    }),
    categoryCode: Joi.string().trim().optional(),
    stage: Joi.string()
      .valid(...validStages)
      .required()
      .messages({
        "any.only": `Stage must be one of: ${validStages.join(", ")}`,
        "any.required": "Stage is required",
      }),
    credits: Joi.array().items(creditSchema).optional().default([]),
  }),

  // Update category
  updateCategory: Joi.object({
    categoryName: Joi.string().trim().optional(),
    categoryCode: Joi.string().trim().optional(),
    stage: Joi.string()
      .valid(...validStages)
      .optional()
      .messages({
        "any.only": `Stage must be one of: ${validStages.join(", ")}`,
      }),
    credits: Joi.array().items(creditSchema).optional(),
  })
    .min(1)
    .messages({
      "object.min": "At least one field must be provided for update",
    }),

  // Add credit to category
  addCredit: creditSchema,

  // Update credit
  updateCredit: Joi.object({
    creditName: Joi.string().trim().optional(),
    points: Joi.number().min(0).max(100).optional().messages({
      "number.base": "Points must be a number",
      "number.min": "Points must be at least 0",
      "number.max": "Points cannot exceed 100",
    }),
    stage: Joi.string()
      .valid(...validStages)
      .optional()
      .messages({
        "any.only": `Stage must be one of: ${validStages.join(", ")}`,
      }),
    applicableFor: Joi.string().optional(),
  })
    .min(1)
    .messages({
      "object.min": "At least one field must be provided for update",
    }),

  // Query parameters validation
  getCategories: Joi.object({
    page: Joi.number().integer().min(1).optional().default(1),
    limit: Joi.number().integer().min(1).max(100).optional().default(10),
    search: Joi.string().trim().optional(),
    stage: Joi.string()
      .valid(...validStages)
      .optional(),
  }),

  getCredits: Joi.object({
    page: Joi.number().integer().min(1).optional().default(1),
    limit: Joi.number().integer().min(1).max(100).optional().default(10),
    stage: Joi.string()
      .valid(...validStages)
      .optional(),
    search: Joi.string().trim().optional(),
  }),

  // Params validation
  categoryParams: Joi.object({
    categoryId: Joi.string().required().messages({
      "any.required": "Category ID is required",
    }),
  }),

  creditParams: Joi.object({
    categoryId: Joi.string().required().messages({
      "any.required": "Category ID is required",
    }),
    creditId: Joi.string().required().messages({
      "any.required": "Credit ID is required",
    }),
  }),
};

module.exports = {
  categoryValidation,
  validStages,
};
