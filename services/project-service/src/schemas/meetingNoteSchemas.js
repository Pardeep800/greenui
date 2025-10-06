const Joi = require("joi");

const actionItemSchema = Joi.object({
    description: Joi.string().trim().required(),
    owner: Joi.string().trim().optional(),
    dueDate: Joi.date().optional(),
    status: Joi.string().valid("pending", "in_progress", "done").optional(),
});

const createMeetingNoteSchema = Joi.object({
    projectId: Joi.string().required(),
    meetingDate: Joi.date().required(),
    meetingTitle: Joi.string().max(200).required(),
    attendees: Joi.array().items(Joi.string()).default([]),
    notes: Joi.string().required(),
    actionItems: Joi.array().items(actionItemSchema).default([]),
    nextMeetingDate: Joi.date().optional(),
});

const updateMeetingNoteSchema = Joi.object({
    meetingDate: Joi.date().optional(),
    meetingTitle: Joi.string().max(200).optional(),
    attendees: Joi.array().items(Joi.string()).optional(),
    notes: Joi.string().optional(),
    actionItems: Joi.array().items(actionItemSchema).optional(),
    nextMeetingDate: Joi.date().optional(),
});

const listMeetingNotesSchema = Joi.object({
    projectId: Joi.string().optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    sortBy: Joi.string().default("meetingDate"),
    sortOrder: Joi.string().valid("asc", "desc").default("desc"),
});

module.exports = {
    createMeetingNoteSchema,
    updateMeetingNoteSchema,
    listMeetingNotesSchema,
};

