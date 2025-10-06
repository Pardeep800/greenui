const Joi = require("joi");

const createRFISchema = Joi.object({
    // Support both old single values and new arrays for backward compatibility
    category: Joi.array().items(Joi.string().max(100)).min(1).optional(),

    categories: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    credit: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    credits: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    query: Joi.string().required(),
    status: Joi.string().valid("pending", "in_progress", "resolved", "closed").optional(),
    priority: Joi.string().valid("low", "medium", "high", "urgent").optional(),
    assignTo: Joi.alternatives().try(
        Joi.string().email(),
        Joi.array().items(Joi.string().email()).min(1)
    ).optional(),
    dueDate: Joi.date().optional(),
    response: Joi.string().optional(),
    responseDate: Joi.date().optional(),
    projectId: Joi.string().required(),
}).custom((value, helpers) => {
    // Ensure at least one category is provided (either old or new format)
    const hasCategory = (value.category && Array.isArray(value.category) && value.category.length > 0) ||
        (value.categories && Array.isArray(value.categories) && value.categories.length > 0);

    if (!hasCategory) {
        return helpers.error('any.custom', { message: 'Either category or categories must be provided' });
    }

    // Ensure at least one credit is provided (either old or new format)
    const hasCredit = (value.credit && Array.isArray(value.credit) && value.credit.length > 0) ||
        (value.credits && Array.isArray(value.credits) && value.credits.length > 0);

    if (!hasCredit) {
        return helpers.error('any.custom', { message: 'Either credit or credits must be provided' });
    }

    return value;
});

const updateRFISchema = Joi.object({
    // Support both old single values and new arrays for backward compatibility
    category: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    categories: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    credit: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    credits: Joi.array().items(Joi.string().max(100)).min(1).optional(),
    query: Joi.string().optional(),
    status: Joi.string().valid("pending", "in_progress", "resolved", "closed").optional(),
    priority: Joi.string().valid("low", "medium", "high", "urgent").optional(),
    assignTo: Joi.alternatives().try(
        Joi.string().email(),
        Joi.array().items(Joi.string().email()).min(1)
    ).optional(),
    dueDate: Joi.date().optional(),
    response: Joi.string().optional(),
    responseDate: Joi.date().optional(),
});

const listRFISchema = Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().default("createdAt"),
    sortOrder: Joi.string().valid("asc", "desc").default("desc"),
    status: Joi.string().valid("pending", "in_progress", "resolved", "closed").optional(),
    priority: Joi.string().valid("low", "medium", "high", "urgent").optional(),
    // Support filtering by category and credit for both old and new field names
    category: Joi.string().optional(),
    credit: Joi.string().optional(),
    projectId: Joi.string().optional(),
});

module.exports = {
    createRFISchema,
    updateRFISchema,
    listRFISchema,
};
