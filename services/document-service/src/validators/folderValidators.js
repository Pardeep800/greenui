const Joi = require("joi");

const createFolderStructureSchema = Joi.object({
  organizationName: Joi.string()
    .min(2)
    .max(100)
    .pattern(/^[a-zA-Z0-9\s\-_.&]+$/)
    .required()
    .messages({
      "string.empty": "Organization name is required",
      "string.min": "Organization name must be at least 2 characters long",
      "string.max": "Organization name must not exceed 100 characters",
      "string.pattern.base": "Organization name contains invalid characters",
    }),

  userId: Joi.string().uuid().required().messages({
    "string.empty": "User ID is required",
    "string.uuid": "User ID must be a valid UUID",
  }),

  correlationId: Joi.string().optional().messages({
    "string.base": "Correlation ID must be a string",
  }),
});

const companyRegistrationSchema = Joi.object({
  organizationName: Joi.string()
    .min(2)
    .max(100)
    .pattern(/^[a-zA-Z0-9\s\-_.&]+$/)
    .required(),

  userId: Joi.string().uuid().required(),

  email: Joi.string().email().required(),

  fullName: Joi.string().min(1).max(100).required(),

  accountType: Joi.string()
    .valid("consultant", "developer", "admin")
    .required(),

  address: Joi.string().max(500).optional(),

  linkedinAddress: Joi.string().uri().optional(),

  companyDescription: Joi.string().max(1000).optional(),

  correlationId: Joi.string().optional(),
});

module.exports = {
  createFolderStructureSchema,
  companyRegistrationSchema,
};
