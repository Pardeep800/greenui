const Joi = require("joi");

// Email notification schema
const emailNotificationSchema = Joi.object({
    to: Joi.alternatives().try(
        Joi.string().email().required(),
        Joi.object({
            email: Joi.string().email().required(),
            name: Joi.string().optional(),
            userId: Joi.string().optional()
        }).required()
    ),
    template: Joi.string().optional(),
    subject: Joi.string().when('template', {
        is: Joi.exist(),
        then: Joi.optional(),
        otherwise: Joi.required()
    }),
    data: Joi.object().default({}),
    priority: Joi.string().valid('low', 'normal', 'high', 'urgent').default('normal'),
    category: Joi.string().optional(),
    tags: Joi.array().items(Joi.string()).default([]),
    scheduledAt: Joi.date().optional(),
    metadata: Joi.object().default({})
});

// Bulk email schema
const bulkEmailSchema = Joi.object({
    emails: Joi.array().items(emailNotificationSchema).min(1).max(100).required()
});

// Notification status query schema
const notificationStatusSchema = Joi.object({
    notificationId: Joi.string().required()
});

// Analytics query schema
const analyticsSchema = Joi.object({
    startDate: Joi.date().optional(),
    endDate: Joi.date().optional(),
    category: Joi.string().optional(),
    template: Joi.string().optional(),
    service: Joi.string().optional()
});

// Template preview schema
const templatePreviewSchema = Joi.object({
    template: Joi.string().required(),
    data: Joi.object().default({})
});

module.exports = {
    emailNotificationSchema,
    bulkEmailSchema,
    notificationStatusSchema,
    analyticsSchema,
    templatePreviewSchema
}; 