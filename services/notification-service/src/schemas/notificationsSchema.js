const Joi = require("joi");

const sendEmailSchema = Joi.object({
  to: Joi.alternatives()
    .try(
      Joi.string().email().required(),
      Joi.object({
        email: Joi.string().email().required(),
        name: Joi.string(),
        userId: Joi.string(),
      })
    )
    .required(),
  template: Joi.string(),
  data: Joi.object(),
  subject: Joi.string(),
  priority: Joi.string(),
  category: Joi.string(),
  tags: Joi.array().items(Joi.string()),
  scheduledAt: Joi.date().iso(),
});

const sendDocumentEmailSchema = Joi.object({
  to: Joi.alternatives()
    .try(
      Joi.string().email().required(),
      Joi.object({
        email: Joi.string().email().required(),
        name: Joi.string(),
        userId: Joi.string(),
      })
    )
    .required(),
  cc: Joi.alternatives().try(
    Joi.string().email(),
    Joi.array().items(Joi.string().email())
  ),
  subject: Joi.string().required(),
  documentUrls: Joi.array().items(Joi.string().uri()).min(1).required(),
  message: Joi.string(),
  priority: Joi.string(),
  category: Joi.string(),
  tags: Joi.array().items(Joi.string()),
  scheduledAt: Joi.date().iso(),
});

const bulkEmailSchema = Joi.object({
  emails: Joi.array().items(sendEmailSchema).min(1).max(100).required(),
});

const templateSchema = Joi.object({
  name: Joi.string().required(),
  description: Joi.string(),
  type: Joi.string().valid("email", "sms", "push"),
  category: Joi.string()
    .valid("auth", "project", "document", "system", "marketing")
    .required(),
  subject: Joi.string().required(),
  htmlContent: Joi.string().required(),
  textContent: Joi.string(),
  variables: Joi.array().items(
    Joi.object({
      name: Joi.string().required(),
      description: Joi.string(),
      required: Joi.boolean(),
      defaultValue: Joi.string(),
    })
  ),
});

module.exports = {
  sendEmailSchema,
  templateSchema,
  bulkEmailSchema,
  sendDocumentEmailSchema,
};
