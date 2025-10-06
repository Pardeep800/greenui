const MeetingNote = require("../models/MeetingNote");
const Logger = require("@leed-ai/logger");
const { getEventBus, PROJECT_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("meeting-note-controller");

class MeetingNoteController {
    constructor() {
        this.create = this.create.bind(this);
        this.list = this.list.bind(this);
        this.getById = this.getById.bind(this);
        this.update = this.update.bind(this);
        this.remove = this.remove.bind(this);
    }

    async create(req, res, next) {
        try {
            const payload = req.body;
            payload.createdBy = req.user.userId;
            payload.organizationId = req.user.organizationId;

            const doc = await MeetingNote.create(payload);

            try {
                const eventBus = getEventBus();
                if (eventBus) {
                    const meetingNoteData = {
                        noteId: doc._id.toString(),
                        content: doc.notes,
                        projectId: doc.projectId,
                        organizationId: doc.organizationId,
                        createdAt: doc.createdAt,
                    };

                    logger.info("Publishing meeting note created event to event bus");
                    const eventId = await eventBus.publish(PROJECT_EVENTS.MEETING_NOTE_CREATED, meetingNoteData, {
                        source: "project-service",
                        correlationId: `meeting-note-created-${doc._id}-${Date.now()}`,
                    });
                    logger.info("Meeting note created event published successfully with event ID:", eventId);
                } else {
                    logger.warn("Event bus not available for meeting note created event");
                }
            } catch (eventError) {
                logger.error("Failed to publish meeting note created event:", eventError);
            }

            res.status(201).json({
                success: true,
                message: "Meeting note created",
                data: doc,
            });
        } catch (error) {
            logger.error("Create meeting note error:", error);
            next(error);
        }
    }

    async list(req, res, next) {
        try {
            const { projectId, page = 1, limit = 10, sortBy = "meetingDate", sortOrder = "desc" } = req.query;

            const query = {
                isDeleted: false,
                organizationId: req.user.organizationId,
            };

            if (projectId) query.projectId = projectId;

            const result = await MeetingNote.paginate(query, {
                page: parseInt(page),
                limit: parseInt(limit),
                sort: { [sortBy]: sortOrder === "desc" ? -1 : 1 },
            });

            res.json({
                success: true,
                message: "Meeting notes fetched",
                data: {
                    notes: result.docs,
                    pagination: {
                        current: result.page,
                        pages: result.totalPages,
                        total: result.totalDocs,
                        limit: result.limit,
                        hasNext: result.hasNextPage,
                        hasPrev: result.hasPrevPage,
                    },
                },
            });
        } catch (error) {
            logger.error("List meeting notes error:", error);
            next(error);
        }
    }

    async getById(req, res, next) {
        try {
            const { noteId } = req.params;
            const doc = await MeetingNote.findOne({ _id: noteId, isDeleted: false, organizationId: req.user.organizationId });
            if (!doc) {
                return res.status(404).json({ success: false, error: { message: "Meeting note not found" } });
            }
            res.json({ success: true, message: "Meeting note fetched", data: doc });
        } catch (error) {
            logger.error("Get meeting note error:", error);
            next(error);
        }
    }

    async update(req, res, next) {
        try {
            const { noteId } = req.params;
            const updates = req.body;
            const doc = await MeetingNote.findOneAndUpdate(
                { _id: noteId, isDeleted: false, organizationId: req.user.organizationId },
                { $set: updates },
                { new: true }
            );
            if (!doc) {
                return res.status(404).json({ success: false, error: { message: "Meeting note not found" } });
            }
            res.json({ success: true, message: "Meeting note updated", data: doc });
        } catch (error) {
            logger.error("Update meeting note error:", error);
            next(error);
        }
    }

    async remove(req, res, next) {
        try {
            const { noteId } = req.params;
            const doc = await MeetingNote.findOneAndUpdate(
                { _id: noteId, isDeleted: false, organizationId: req.user.organizationId },
                { $set: { isDeleted: true } },
                { new: true }
            );
            if (!doc) {
                return res.status(404).json({ success: false, error: { message: "Meeting note not found" } });
            }
            res.json({ success: true, message: "Meeting note deleted", data: doc });
        } catch (error) {
            logger.error("Delete meeting note error:", error);
            next(error);
        }
    }
}

module.exports = new MeetingNoteController();

