const Joi = require("joi");

const promoteUserSchema = Joi.object({
  userId: Joi.string().min(1).required(),
  reason: Joi.string().min(10).max(500).required(),
});

const demoteUserSchema = Joi.object({
  userId: Joi.string().min(1).required(),
  reason: Joi.string().min(10).max(500).required(),
});

const generateHeadersSchema = Joi.object({
  method: Joi.string()
    .valid("GET", "POST", "PUT", "DELETE", "PATCH")
    .required(),
  endpoint: Joi.string().min(1).required(),
  body: Joi.object().default({}),
});

const updateUserSchema = Joi.object({
  isActive: Joi.boolean().optional(),
  roles: Joi.string().valid("admin", "user", "manager", "super_admin", "default_user").optional(),
  permissions: Joi.array().items(Joi.string()).optional(),
  isCompanyAdmin: Joi.boolean().optional(),
  profileCompletionStatus: Joi.string().valid("incomplete", "complete", "invited").optional(),
  status: Joi.string().valid("active", "inactive", "suspended").optional(),
  accountType: Joi.string().valid("freemium", "developer", "consultant", "enterprise").optional()
});

const deleteUserSchema = Joi.object({
  reason: Joi.string().min(10).max(500).required()
});

module.exports = {
  promoteUserSchema,
  demoteUserSchema,
  generateHeadersSchema,
  updateUserSchema,
  deleteUserSchema,
};
