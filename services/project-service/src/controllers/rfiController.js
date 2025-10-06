const RFI = require("../models/RFI");
const Project = require("../models/Project");
const Logger = require("@leed-ai/logger");
const { getEventBus, NOTIFICATION_EVENTS, PROJECT_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("rfi-controller");

class RFIController {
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
            payload.projectId = req.body.projectId;

            const doc = await RFI.create(payload);
            logger.info("doc", doc, "payload", payload);

            try {
                const eventBus = getEventBus();
                if (eventBus) {
                    const categories = doc.categories || doc.category || [];
                    const credits = doc.credits || doc.credit || [];

                    const rfiData = {
                        rfiId: doc._id.toString(),
                        query: doc.query,
                        categories: Array.isArray(categories) ? categories : (categories ? [categories] : []),
                        credits: Array.isArray(credits) ? credits : (credits ? [credits] : []),
                        projectId: doc.projectId,
                        organizationId: doc.organizationId,
                        createdAt: doc.createdAt,
                    };

                    logger.info("Publishing RFI created event to event bus with data:", JSON.stringify(rfiData, null, 2));
                    const eventId = await eventBus.publish(PROJECT_EVENTS.RFI_CREATED, rfiData, {
                        source: "project-service",
                        correlationId: `rfi-created-${doc._id}-${Date.now()}`,
                    });
                    logger.info("RFI created event published successfully with event ID:", eventId);
                } else {
                    logger.warn("Event bus not available for RFI created event");
                }
            } catch (eventError) {
                logger.error("Failed to publish RFI created event:", eventError);
            }

            try {
                const to = [];
                if (payload.assignTo && Array.isArray(payload.assignTo)) {
                    to.push(...payload.assignTo);
                } else if (payload.assignTo) {
                    to.push(payload.assignTo);
                }
                const cc = [];
                // Handle both old and new field names for categories
                const categories = payload.categories || payload.category || [];
                const categoriesText = Array.isArray(categories) ? categories.join(', ') : categories;

                // Handle both old and new field names for credits
                const credits = payload.credits || payload.credit || [];
                const creditsText = Array.isArray(credits) ? credits.join(', ') : credits;

                // Fetch project name
                let projectName = "Unknown Project";
                try {
                    const project = await Project.findOne({
                        projectId: doc.projectId,
                        organizationId: doc.organizationId,
                        isDeleted: false
                    }).select('name');
                    if (project) {
                        projectName = project.name;
                    }
                } catch (projectError) {
                    logger.warn("Failed to fetch project name:", projectError);
                }

                const subject = `New RFI: ${categoriesText} ${creditsText ? `(${creditsText})` : ""}`.trim();

                if (to.length > 0) {
                    logger.info("Attempting to send email to:", to);

                    try {
                        const eventBus = getEventBus();
                        if (!eventBus) {
                            logger.error("Event bus not initialized");
                            throw new Error("Event bus not initialized");
                        }

                        for (const recipientEmail of to) {
                            const emailData = {
                                to: recipientEmail,
                                subject: subject,
                                template: "rfi-created",
                                data: {
                                    requesterName: req.user.fullName || req.user.email || req.user.userId,
                                    projectName: projectName,
                                    categories: Array.isArray(payload.categories || payload.category) ?
                                        (payload.categories || payload.category) :
                                        (payload.category ? [payload.category] : []),
                                    credits: Array.isArray(payload.credits || payload.credit) ?
                                        (payload.credits || payload.credit) :
                                        (payload.credit ? [payload.credit] : []),
                                    query: payload.query,
                                    comments: payload.response || "",
                                    createdAt: new Date().toISOString(),
                                },
                                service: "project-service",
                                correlationId: `rfi-${doc._id}-${Date.now()}-${recipientEmail}`,
                            };

                            logger.info("Publishing email event to event bus for recipient:", recipientEmail);
                            const eventId = await eventBus.publish(NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED, emailData);
                            logger.info("Email event published successfully with event ID:", eventId, "for recipient:", recipientEmail);
                        }

                        logger.info("All RFI emails sent successfully to:", to);
                    } catch (publishError) {
                        logger.error("Failed to publish email event:", publishError);
                        throw publishError;
                    }
                } else {
                    logger.warn("No recipients specified for RFI email notification");
                }
            } catch (emailError) {
                logger.error("Email error:", emailError);
                next(emailError);
            }

            res.status(201).json({
                success: true,
                message: "RFI created successfully",
                data: doc,
            });
        } catch (error) {
            logger.error("Create RFI error:", error);
            next(error);
        }
    }

    async list(req, res, next) {
        try {
            const { page = 1, limit = 10, sortBy = "createdAt", sortOrder = "desc", status, priority, category, credit, projectId } = req.query;

            const query = {
                isDeleted: false,
                organizationId: req.user.organizationId,
            };
            
            if (projectId) query.projectId = projectId;
            if (status) query.status = status;
            if (priority) query.priority = priority;

            // Handle category filtering for both old and new field names
            if (category) {
                query.$or = [
                    { categories: { $in: [category] } },
                    { category: category }
                ];
            }
            // Handle credit filtering for both old and new field names
            if (credit) {
                if (query.$or) {
                    query.$and = [
                        { $or: query.$or },
                        {
                            $or: [
                                { credits: { $in: [credit] } },
                                { credit: credit }
                            ]
                        }
                    ];
                    delete query.$or;
                } else {
                    query.$or = [
                        { credits: { $in: [credit] } },
                        { credit: credit }
                    ];
                }
            }

            const result = await RFI.paginate(query, {
                page: parseInt(page),
                limit: parseInt(limit),
                sort: { [sortBy]: sortOrder === "desc" ? -1 : 1 },
            });

            res.json({
                success: true,
                message: "RFIs fetched successfully",
                data: {
                    rfis: result.docs,
                    projectId: projectId,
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
            logger.error("List RFIs error:", error);
            next(error);
        }
    }

    async getById(req, res, next) {
        try {
            const { rfiId } = req.params;
            const doc = await RFI.findOne({ _id: rfiId, isDeleted: false, organizationId: req.user.organizationId });
            if (!doc) {
                return res.status(404).json({ success: false, error: { message: "RFI not found" } });
            }
            res.json({ success: true, message: "RFI fetched successfully", data: doc });
        } catch (error) {
            logger.error("Get RFI error:", error);
            next(error);
        }
    }

    async update(req, res, next) {
        try {
            const { rfiId } = req.params;
            const updates = req.body;

            // Get the original document to check for changes
            const originalDoc = await RFI.findOne({ _id: rfiId, isDeleted: false, organizationId: req.user.organizationId });
            if (!originalDoc) {
                return res.status(404).json({ success: false, error: { message: "RFI not found" } });
            }

            const doc = await RFI.findOneAndUpdate(
                { _id: rfiId, isDeleted: false, organizationId: req.user.organizationId },
                { $set: updates },
                { new: true }
            );

            // Send email notifications if assignTo field was updated
            if (updates.assignTo && updates.assignTo.length > 0) {
                try {
                    const to = Array.isArray(updates.assignTo) ? updates.assignTo : [updates.assignTo];

                    // Handle both old and new field names for categories
                    const categories = updates.categories || updates.category || doc.categories || doc.category || [];
                    const categoriesText = Array.isArray(categories) ? categories.join(', ') : categories;

                    // Handle both old and new field names for credits
                    const credits = updates.credits || updates.credit || doc.credits || doc.credit || [];
                    const creditsText = Array.isArray(credits) ? credits.join(', ') : credits;

                    // Fetch project name
                    let projectName = "Unknown Project";
                    try {
                        const project = await Project.findOne({
                            projectId: doc.projectId,
                            organizationId: doc.organizationId,
                            isDeleted: false
                        }).select('name');
                        if (project) {
                            projectName = project.name;
                        }
                    } catch (projectError) {
                        logger.warn("Failed to fetch project name for update email:", projectError);
                    }

                    const subject = `RFI Updated: ${categoriesText} ${creditsText ? `(${creditsText})` : ""}`.trim();

                    logger.info("Attempting to send update email to:", to);

                    const eventBus = getEventBus();
                    if (!eventBus) {
                        logger.error("Event bus not initialized");
                        throw new Error("Event bus not initialized");
                    }

                    for (const recipientEmail of to) {
                        const emailData = {
                            to: recipientEmail,
                            subject: subject,
                            template: "rfi-updated",
                            data: {
                                requesterName: req.user.fullName || req.user.email || req.user.userId,
                                projectName: projectName,
                                categories: Array.isArray(updates.categories || updates.category || doc.categories || doc.category) ?
                                    (updates.categories || updates.category || doc.categories || doc.category) :
                                    (updates.category ? [updates.category] : (doc.category ? [doc.category] : [])),
                                credits: Array.isArray(updates.credits || updates.credit || doc.credits || doc.credit) ?
                                    (updates.credits || updates.credit || doc.credits || doc.credit) :
                                    (updates.credit ? [updates.credit] : (doc.credit ? [doc.credit] : [])),
                                query: updates.query || doc.query,
                                comments: updates.response || doc.response || "",
                                updatedAt: new Date().toISOString(),
                                changes: Object.keys(updates).filter(key => key !== 'assignTo'),
                            },
                            service: "project-service",
                            correlationId: `rfi-update-${doc._id}-${Date.now()}-${recipientEmail}`,
                        };

                        logger.info("Publishing RFI update email event to event bus for recipient:", recipientEmail);
                        const eventId = await eventBus.publish(NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED, emailData);
                        logger.info("RFI update email event published successfully with event ID:", eventId, "for recipient:", recipientEmail);
                    }

                    logger.info("All RFI update emails sent successfully to:", to);
                } catch (emailError) {
                    logger.error("Failed to send RFI update email notifications:", emailError);
                    // Don't throw error here, just log it as the update was successful
                }
            }

            res.json({ success: true, message: "RFI updated successfully", data: doc });
        } catch (error) {
            logger.error("Update RFI error:", error);
            next(error);
        }
    }

    async remove(req, res, next) {
        try {
            const { rfiId } = req.params;
            const doc = await RFI.findOneAndUpdate(
                { _id: rfiId, isDeleted: false, organizationId: req.user.organizationId },
                { $set: { isDeleted: true } },
                { new: true }
            );
            if (!doc) {
                return res.status(404).json({ success: false, error: { message: "RFI not found" } });
            }
            res.json({ success: true, message: "RFI deleted successfully", data: doc });
        } catch (error) {
            logger.error("Delete RFI error:", error);
            next(error);
        }
    }
}

module.exports = new RFIController();
