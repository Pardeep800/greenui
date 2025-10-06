const Joi = require("joi");

const validStages = [
  "concept",
  "schematic",
  "detailed",
  "construction",
  "design",
];

const validLeedVersion = ["v4", "v4.1"];

const validTypology = [
  "office",
  "retail",
  "residential",
  "schools",
  "data_centres",
  "warehouse_and_distribution_centre",
  "core_and_shell",
  "healthcare",
  "education",
  "hospitality",
  "industrial",
  "mixed_use",
  "existing_buildings",
];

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
  url: Joi.string().optional(),
});

const sampleSchema = Joi.object({
  name: Joi.string().trim().required().messages({
    "string.empty": "Sample name is required",
    "any.required": "Sample name is required",
  }),
  type: Joi.string().valid("text", "file").required().messages({
    "any.only": "Type must be either 'text' or 'file'",
    "any.required": "Type is required",
  }),
  content: Joi.when("type", {
    is: "text",
    then: Joi.string().trim().required().messages({
      "string.empty": "Content is required for text type samples",
      "any.required": "Content is required for text type samples",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Content field is not allowed for file type samples",
    }),
  }),
  fileAttachment: Joi.when("type", {
    is: "file",
    then: Joi.string().required().messages({
      "any.required": "File attachment is required for file type samples",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown":
        "File attachment field is not allowed for text type samples",
    }),
  }),
});

const updateSamples = Joi.object({
  samples: Joi.array().items(sampleSchema).min(1).required().messages({
    "array.min": "At least one sample must be provided",
    "any.required": "Samples array is required",
  }),
});

const updateSamplesMultipart = Joi.object({
  samples: Joi.string().required().messages({
    "any.required": "Samples JSON string is required for multipart uploads",
  }),
});

const categoryValidation = {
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

  updateCategory: Joi.object({
    // categoryName: Joi.string().trim().optional(),
    // categoryCode: Joi.string().trim().optional(),
    stage: Joi.string()
      .valid(...validStages)
      .optional()
      .messages({
        "any.only": `Stage must be one of: ${validStages.join(", ")}`,
      }),
    credits: Joi.array().items(creditSchema).optional(),
  })
    .min(0)
    .messages({
      "object.min": "At least one field must be provided for update",
    }),

  addCredit: creditSchema,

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
    url: Joi.string().optional(),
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
    .min(0)
    .messages({
      "object.min": "At least one field must be provided for update",
    }),

  updateSamples: updateSamples,
  updateSamplesMultipart: updateSamplesMultipart,

  getCategories: Joi.object({
    page: Joi.number().integer().min(0).optional().default(1),
    limit: Joi.number().integer().min(0).max(100).optional().default(10),
    search: Joi.string().trim().optional().allow(""),
    stage: Joi.string()
      .valid(...validStages)
      .optional()
      .allow(""),
    leedVersion: Joi.string()
      .valid(...validLeedVersion)
      .optional()
      .allow(""),
    typology: Joi.string()
      .valid(...validTypology)
      .optional()
      .allow("")
      .messages({
        "any.only": `Typology must be one of: ${validTypology.join(", ")}`,
      }),
    guidelines: Joi.string().trim().optional().allow("").messages({
      "string.base": "Guidelines must be a string",
    }),
    projectId: Joi.string().uuid().optional().messages({
      "string.guid": "Project ID must be a valid UUID",
    }),
  }),

  getCredits: Joi.object({
    page: Joi.number().integer().min(0).optional().default(1),
    limit: Joi.number().integer().min(0).max(100).optional().default(10),
    stage: Joi.string()
      .valid(...validStages)
      .optional()
      .allow(""),
    search: Joi.string().trim().optional().allow(""),
    typology: Joi.string()
      .valid(...validTypology)
      .optional()
      .allow("")
      .messages({
        "any.only": `Typology must be one of: ${validTypology.join(", ")}`,
      }),
    leedVersion: Joi.string()
      .valid(...validLeedVersion)
      .optional()
      .allow(""),
    guidelines: Joi.string().trim().optional().allow(""),
  }),

  categoryParams: Joi.object({
    categoryId: Joi.string().required().messages({
      "any.required": "Category ID or Category Code is required",
    }),
  }),

  creditParams: Joi.object({
    categoryId: Joi.string().required().messages({
      "any.required": "Category ID or Category Code is required",
    }),
    creditId: Joi.string().required().messages({
      "any.required": "Credit ID or Credit Code is required",
    }),
  }),

  sampleDeleteParams: Joi.object({
    categoryId: Joi.string().required().messages({
      "any.required": "Category ID or Category Code is required",
    }),
    creditId: Joi.string().required().messages({
      "any.required": "Credit ID or Credit Code is required",
    }),
    sampleIndex: Joi.number().integer().min(0).required().messages({
      "number.base": "Sample index must be a number",
      "number.integer": "Sample index must be an integer",
      "number.min": "Sample index must be 0 or greater",
      "any.required": "Sample index is required",
    }),
  }),
};

module.exports = {
  categoryValidation,
  validStages,
  validLeedVersion,
  validTypology,
};
