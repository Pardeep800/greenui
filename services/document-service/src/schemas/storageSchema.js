const Joi = require("joi");

const projectStorageQuerySchema = Joi.object({
  extension: Joi.alternatives()
    .try(Joi.string(), Joi.array().items(Joi.string()))
    .optional(),
  folderType: Joi.string()
    .valid(
      "Upload",
      "Archive",
      "Output",
      "LEED-PI",
      "LEED-IP",
      "LEED-LT",
      "LEED-SS",
      "LEED-WE",
      "LEED-EA",
      "LEED-MR",
      "LEED-IEQ",
      "LEED-IN"
    )
    .optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
  isDeleted: Joi.boolean().optional(),
});

const sasTokenSchema = Joi.object({
  blobName: Joi.string().required().messages({
    "any.required": "Blob name is required",
    "string.empty": "Blob name cannot be empty",
  }),
  permissions: Joi.string()
    .valid("r", "w", "rw", "rwd", "rwdl", "rwdlc")
    .default("r")
    .optional(),
  expiresInMinutes: Joi.number()
    .integer()
    .min(1)
    .max(1440)
    .default(60)
    .optional()
    .messages({
      "number.min": "Expiration time must be at least 1 minute",
      "number.max": "Expiration time cannot exceed 1440 minutes (24 hours)",
    }),
});

const bulkSasTokenSchema = Joi.object({
  blobNames: Joi.array()
    .items(Joi.string().required())
    .min(1)
    .max(100)
    .required()
    .messages({
      "any.required": "Blob names array is required",
      "array.min": "At least one blob name is required",
      "array.max": "Maximum 100 blob names allowed per request",
      "string.empty": "Blob names cannot be empty",
    }),
  permissions: Joi.string()
    .valid("r", "w", "rw", "rwd", "rwdl", "rwdlc")
    .default("r")
    .optional(),
  expiresInMinutes: Joi.number()
    .integer()
    .min(1)
    .max(1440)
    .default(60)
    .optional()
    .messages({
      "number.min": "Expiration time must be at least 1 minute",
      "number.max": "Expiration time cannot exceed 1440 minutes (24 hours)",
    }),
});

module.exports = {
  projectStorageQuerySchema,
  sasTokenSchema,
  bulkSasTokenSchema,
};
