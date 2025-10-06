const Joi = require("joi");

const getLeedCredits = Joi.object({
  leedVersion: Joi.string().valid("v4", "v4.1").optional(),
  category: Joi.string().optional(),
  type: Joi.string().valid("Credit", "Prerequisite").optional(),
  enabled: Joi.boolean().optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
  search: Joi.string().optional(),
});

const getLeedCredit = Joi.object({
  creditCode: Joi.string().required().uppercase(),
});

const getLeedCreditsByCategory = Joi.object({
  categoryCode: Joi.string().required().uppercase(),
});

module.exports = {
  leedCreditsValidation: {
    getLeedCredits,
    getLeedCredit,
    getLeedCreditsByCategory,
  },
};
