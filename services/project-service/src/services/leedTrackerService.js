const LeedTracker = require("../models/LeedTracker");
const Logger = require("@leed-ai/logger");
const { getEventBus, PROJECT_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("leed-tracker-service");

class LeedTrackerService {
    constructor() {
        this.eventBus = null;
        logger.info("LeedTracker service constructor");
        this.isInitialized = false;
    }

    async initialize() {
        try {
            this.eventBus = getEventBus();
            if (!this.eventBus) {
                logger.error("Event bus not available");
                return false;
            }

            await this.setupEventHandlers();
            this.isInitialized = true;
            logger.info("LeedTracker service initialized successfully");
            return true;
        } catch (error) {
            logger.error("Failed to initialize LeedTracker service:", error);
            return false;
        }
    }

    async setupEventHandlers() {
        try {
            // Event handlers are managed by the event subscriber
            logger.info("Event handlers are managed by event subscriber");
        } catch (error) {
            logger.error("Failed to setup event handlers:", error);
            throw error;
        }
    }

    async handleRFICreated(event) {
        try {
            const { data } = event;

            logger.info("RFI created event received:", JSON.stringify(data, null, 2));

            if (!data.projectId) {
                logger.warn("RFI created event missing projectId, skipping LeedTracker update");
                return;
            }

            logger.info(`Processing RFI created event for project ${data.projectId}:`, data.rfiId);

            const leedTracker = await LeedTracker.findOne({
                projectId: data.projectId,
                organizationId: data.organizationId
            });

            if (!leedTracker) {
                logger.warn(`LeedTracker not found for project ${data.projectId} in organization ${data.organizationId}`);
                return;
            }

            logger.info(`Found LeedTracker for project ${data.projectId}, adding RFI to credits`);

            // Add RFI to specific credits based on categories and credits
            await this.addRFIToCredits(leedTracker, data.categories || [], data.credits || [], data.query, data.rfiId, data.createdAt);

            await leedTracker.save();

            logger.info(`RFI ${data.rfiId} added to LeedTracker credits for project ${data.projectId}`);

            await this.publishLeedTrackerUpdated(leedTracker, "rfi_added", data.rfiId);
        } catch (error) {
            logger.error("Error handling RFI created event:", error);
        }
    }

    async handleMeetingNoteCreated(event) {
        try {
            const { data } = event;

            if (!data.projectId) {
                logger.warn("Meeting note created event missing projectId, skipping LeedTracker update");
                return;
            }

            logger.info(`Processing meeting note created event for project ${data.projectId}:`, data.noteId);

            const leedTracker = await LeedTracker.findOne({
                projectId: data.projectId,
                organizationId: data.organizationId
            });

            if (!leedTracker) {
                logger.warn(`LeedTracker not found for project ${data.projectId} in organization ${data.organizationId}`);
                return;
            }

            // Add meeting note to root level
            const meetingNoteData = {
                noteId: data.noteId,
                content: data.content,
                createdAt: data.createdAt || new Date(),
            };

            leedTracker.meetingNotes.push(meetingNoteData);
            await leedTracker.save();

            logger.info(`Meeting note ${data.noteId} added to LeedTracker credits for project ${data.projectId}`);

            await this.publishLeedTrackerUpdated(leedTracker, "meeting_note_added", data.noteId);
        } catch (error) {
            logger.error("Error handling meeting note created event:", error);
        }
    }

    async publishLeedTrackerUpdated(leedTracker, action, itemId) {
        try {
            if (!this.eventBus) return;

            const updateData = {
                projectId: leedTracker.projectId,
                organizationId: leedTracker.organizationId,
                action: action,
                itemId: itemId,
                rfisCount: leedTracker.rfis.length,
                meetingNotesCount: leedTracker.meetingNotes.length,
                updatedAt: new Date().toISOString(),
            };

            await this.eventBus.publish(PROJECT_EVENTS.LEED_TRACKER_UPDATED, updateData, {
                source: "project-service",
                correlationId: `leed-tracker-updated-${leedTracker.projectId}-${Date.now()}`,
            });

            logger.info(`LeedTracker updated event published for project ${leedTracker.projectId}`);
        } catch (error) {
            logger.error("Failed to publish LeedTracker updated event:", error);
        }
    }

    async getLeedTracker(projectId, organizationId) {
        try {
            return await LeedTracker.findOne({
                projectId,
                organizationId
            });
        } catch (error) {
            logger.error("Error getting LeedTracker:", error);
            throw error;
        }
    }

    async createLeedTracker(projectId, organizationId) {
        try {
            const leedTracker = new LeedTracker({
                projectId,
                organizationId,
                categories: [],
                rfis: [],
                meetingNotes: [],
            });

            await leedTracker.save();
            logger.info(`LeedTracker created for project ${projectId}`);
            return leedTracker;
        } catch (error) {
            logger.error("Error creating LeedTracker:", error);
            throw error;
        }
    }

    async getProjectRFIs(projectId, organizationId) {
        try {
            const leedTracker = await LeedTracker.findOne({
                projectId,
                organizationId
            });

            if (!leedTracker) {
                logger.warn(`LeedTracker not found for project ${projectId}`);
                return [];
            }

            return leedTracker.rfis || [];
        } catch (error) {
            logger.error("Error getting project RFIs:", error);
            throw error;
        }
    }

    async getProjectMeetingNotes(projectId, organizationId) {
        try {
            const leedTracker = await LeedTracker.findOne({
                projectId,
                organizationId
            });

            if (!leedTracker) {
                logger.warn(`LeedTracker not found for project ${projectId}`);
                return [];
            }

            return leedTracker.meetingNotes || [];
        } catch (error) {
            logger.error("Error getting project meeting notes:", error);
            throw error;
        }
    }

    async addRFIToCredits(leedTracker, categories, credits, query, rfiId, createdAt) {
        try {
            const hasTrackerCats = Array.isArray(leedTracker?.categories) && leedTracker.categories.length > 0;
            if (!hasTrackerCats) {
                logger.warn("LeedTracker has no categories, cannot add RFI to credits");
                return;
            }

            const normalizedCategories = Array.isArray(categories)
                ? categories.map(c => String(c).toUpperCase())
                : [];
            const normalizedCredits = Array.isArray(credits)
                ? credits.map(c => String(c).toUpperCase())
                : [];

            const rfiData = {
                rfiId: rfiId,
                query: query,
                createdAt: createdAt || new Date()
            };

            let updatedCredits = 0;
            let updatedCategories = 0;

            const categoryNameMap = {
                IEQ: "Indoor Environmental Quality",
                LT: "Location and Transportation",
                SS: "Sustainable Sites",
                WE: "Water Efficiency",
                EA: "Energy and Atmosphere",
                MR: "Materials and Resources",
                IN: "Innovation",
                IP: "Integrative Process",
                RP: "Regional Priority"
            };

            if (normalizedCredits.length > 0) {
                for (const creditCode of normalizedCredits) {
                    let category = null;
                    const prefixMatch = creditCode.match(/^([A-Z]{1,3})/);
                    if (prefixMatch) {
                        category = leedTracker.categories.find(cat => cat.categoryCode === prefixMatch[1]);
                    }
                    if (!category) {
                        category = leedTracker.categories.find(cat => cat.credits.some(cr => cr.creditCode === creditCode));
                    }
                    if (!category) {
                        const derivedCatCode = prefixMatch ? prefixMatch[1] : "GEN";
                        category = { categoryCode: derivedCatCode, categoryName: categoryNameMap[derivedCatCode] || derivedCatCode, points: 0, credits: [] };
                        leedTracker.categories.push(category);
                        updatedCategories++;
                    }

                    const credit = category.credits.find(cr => cr.creditCode === creditCode);
                    if (!credit) {
                        category.credits.push({
                            creditCode: creditCode,
                            creditName: creditCode,
                            points: 0,
                            assignedTo: "",
                            comments: "",
                            requirement: "",
                            points_achieved: 0,
                            rfis: []
                        });
                    }

                    const target = category.credits.find(cr => cr.creditCode === creditCode);
                    target.rfis.push(rfiData);
                    if (!target.assignedTo) target.assignedTo = "RFI Generated";
                    updatedCredits++;
                }
            } else if (normalizedCategories.length > 0) {
                for (const categoryCode of normalizedCategories) {
                    let category = leedTracker.categories.find(cat => cat.categoryCode === categoryCode);
                    if (!category) {
                        category = { categoryCode: categoryCode, categoryName: categoryNameMap[categoryCode] || categoryCode, points: 0, credits: [] };
                        leedTracker.categories.push(category);
                    }
                    updatedCategories++;
                    for (const c of category.credits) {
                        c.rfis.push(rfiData);
                        if (!c.assignedTo) c.assignedTo = "RFI Generated";
                        updatedCredits++;
                    }
                }
            } else {
                logger.warn("No categories or credits specified in RFI, skipping credit updates");
                return;
            }

            logger.info(`Added RFI ${rfiId} to ${updatedCredits} credits across ${updatedCategories} categories`);
        } catch (error) {
            logger.error("Error adding RFI to credits:", error);
        }
    }

}

module.exports = new LeedTrackerService();

