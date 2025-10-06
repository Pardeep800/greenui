const cron = require("node-cron");
const Logger = require("@leed-ai/logger");
const { EventBus } = require("@leed-ai/event-bus");
const { CustomError } = require("@leed-ai/errors");
const azureBlobStorageService = require("./azureBlobStorageService");
const { Document } = require("../models/Document");

const logger = new Logger("document-service-archival");

class DocumentArchivalService {
  constructor() {
    this.eventBus = new EventBus();
    this.isRunning = false;
    this.archivalSchedule = process.env.ARCHIVAL_SCHEDULE || "0 2 * * 0";
    this.archivalDelayDays = parseInt(process.env.ARCHIVAL_DELAY_DAYS) || 30;
    this.scheduledJob = null;
  }

  start() {
    if (this.isRunning) {
      logger.warn("Document archival service is already running");
      return;
    }

    this.scheduledJob = cron.schedule(
      this.archivalSchedule,
      async () => {
        await this.performScheduledArchival();
      },
      {
        scheduled: true,
        timezone: process.env.TIMEZONE || "UTC",
      }
    );

    this.isRunning = true;
    logger.info("Document archival service started", {
      schedule: this.archivalSchedule,
      archivalDelayDays: this.archivalDelayDays,
    });
  }

  stop() {
    if (this.scheduledJob) {
      this.scheduledJob.stop();
      this.scheduledJob = null;
    }
    this.isRunning = false;
    logger.info("Document archival service stopped");
  }

  async performScheduledArchival() {
    try {
      logger.info("Starting scheduled document archival process");

      const eligibleProjects = await this.getEligibleProjectsForArchival();
      logger.info(
        `Found ${eligibleProjects.length} projects eligible for archival`
      );

      const results = {
        totalProjects: eligibleProjects.length,
        successfulArchival: 0,
        failedArchival: 0,
        errors: [],
      };

      for (const project of eligibleProjects) {
        try {
          await this.archiveProjectDocuments(project.projectId, {
            isScheduled: true,
            completedAt: project.completedAt,
            projectStatus: project.status,
          });

          results.successfulArchival++;
          logger.info(`Successfully archived project: ${project.projectId}`);
        } catch (error) {
          results.failedArchival++;
          results.errors.push({
            projectId: project.projectId,
            error: error.message,
          });
          logger.error(
            `Failed to archive project ${project.projectId}:`,
            error
          );
        }
      }

      await this.eventBus.publish("document.archival.completed", {
        timestamp: new Date(),
        results,
        archivalType: "scheduled",
      });

      logger.info("Scheduled archival process completed", results);
      return results;
    } catch (error) {
      logger.error("Scheduled archival process failed:", error);

      await this.eventBus.publish("document.archival.failed", {
        timestamp: new Date(),
        error: error.message,
        archivalType: "scheduled",
      });

      throw error;
    }
  }

  async getEligibleProjectsForArchival() {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.archivalDelayDays);

      const eligibleProjects = await Document.aggregate([
        {
          $match: {
            "metadata.projectStatus": "COMPLETED",
            "metadata.completedAt": { $lte: cutoffDate },
            "metadata.archived": { $ne: true },
          },
        },
        {
          $group: {
            _id: "$projectId",
            projectId: { $first: "$projectId" },
            completedAt: { $first: "$metadata.completedAt" },
            status: { $first: "$metadata.projectStatus" },
            documentCount: { $sum: 1 },
          },
        },
      ]);

      return eligibleProjects.map((project) => ({
        projectId: project._id,
        completedAt: project.completedAt,
        status: project.status,
        documentCount: project.documentCount,
      }));
    } catch (error) {
      logger.error("Failed to get eligible projects for archival:", error);
      throw new CustomError(
        `Failed to get eligible projects: ${error.message}`,
        500
      );
    }
  }

  async archiveProjectDocuments(projectId, options = {}) {
    try {
      const {
        isScheduled = false,
        completedAt = null,
        projectStatus = null,
        force = false,
      } = options;

      logger.info(`Starting archival for project: ${projectId}`, {
        isScheduled,
        completedAt,
        projectStatus,
      });

      if (!force) {
        const isEligible = await this.validateProjectForArchival(projectId);
        if (!isEligible) {
          throw new CustomError(
            `Project ${projectId} is not eligible for archival`,
            400
          );
        }
      }

      const beforeStats =
        await azureBlobStorageService.getProjectStorageStats(projectId);

      const archivalResult =
        await azureBlobStorageService.moveProjectToColdStorage(projectId);

      await this.updateDocumentArchivalStatus(projectId);

      const afterStats =
        await azureBlobStorageService.getProjectStorageStats(projectId);

      const archivalInfo = {
        projectId,
        archivedAt: new Date(),
        documentsCount: archivalResult.documentsCount,
        containerName: archivalResult.containerName,
        beforeStats: {
          totalSize: beforeStats.totalSize,
          hotStorageSize: beforeStats.hotStorageSize,
          coldStorageSize: beforeStats.coldStorageSize,
        },
        afterStats: {
          totalSize: afterStats.totalSize,
          hotStorageSize: afterStats.hotStorageSize,
          coldStorageSize: afterStats.coldStorageSize,
        },
        sizeMoved: beforeStats.hotStorageSize,
        isScheduled,
        completedAt,
        projectStatus,
      };

      await this.eventBus.publish("document.project.archived", archivalInfo);

      logger.info(`Project archival completed: ${projectId}`, archivalInfo);
      return archivalInfo;
    } catch (error) {
      logger.error(`Failed to archive project ${projectId}:`, error);

      await this.eventBus.publish("document.project.archival.failed", {
        projectId,
        error: error.message,
        timestamp: new Date(),
        isScheduled,
        options,
      });

      throw error;
    }
  }

  async validateProjectForArchival(projectId) {
    try {
      const documentCount = await Document.countDocuments({ projectId });
      if (documentCount === 0) {
        logger.warn(`No documents found for project ${projectId}`);
        return false;
      }

      const archivedDocuments = await Document.findOne({
        projectId,
        "metadata.archived": true,
      });

      if (archivedDocuments) {
        logger.warn(`Project ${projectId} is already archived`);
        return false;
      }

      return true;
    } catch (error) {
      logger.error(
        `Failed to validate project for archival: ${projectId}`,
        error
      );
      return false;
    }
  }

  async updateDocumentArchivalStatus(projectId) {
    try {
      const updateResult = await Document.updateMany(
        { projectId },
        {
          $set: {
            "metadata.archived": true,
            "metadata.archivedAt": new Date(),
            "metadata.storageType": "cold",
          },
        }
      );

      logger.info(
        `Updated archival status for ${updateResult.modifiedCount} documents in project ${projectId}`
      );
      return updateResult;
    } catch (error) {
      logger.error(
        `Failed to update document archival status for project ${projectId}:`,
        error
      );
      throw error;
    }
  }

  async manualArchival(projectId, options = {}) {
    try {
      logger.info(`Manual archival triggered for project: ${projectId}`);

      const result = await this.archiveProjectDocuments(projectId, {
        ...options,
        isScheduled: false,
        force: options.force || false,
      });

      await this.eventBus.publish("document.manual.archival.completed", {
        ...result,
        triggeredBy: options.userId || "system",
        triggeredAt: new Date(),
      });

      return result;
    } catch (error) {
      logger.error(`Manual archival failed for project ${projectId}:`, error);
      throw error;
    }
  }

  async getArchivalStatistics(timeframe = "30d") {
    try {
      const timeframeDays = this.parseTimeframe(timeframe);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - timeframeDays);

      const stats = await Document.aggregate([
        {
          $match: {
            "metadata.archivedAt": { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$metadata.archivedAt" },
              month: { $month: "$metadata.archivedAt" },
              day: { $dayOfMonth: "$metadata.archivedAt" },
            },
            projectsArchived: { $addToSet: "$projectId" },
            documentsArchived: { $sum: 1 },
            totalSize: { $sum: "$fileSize" },
          },
        },
        {
          $project: {
            date: {
              $dateFromParts: {
                year: "$_id.year",
                month: "$_id.month",
                day: "$_id.day",
              },
            },
            projectsCount: { $size: "$projectsArchived" },
            documentsArchived: 1,
            totalSize: 1,
          },
        },
        {
          $sort: { date: 1 },
        },
      ]);

      return {
        timeframe,
        startDate,
        endDate: new Date(),
        dailyStats: stats,
        summary: {
          totalProjectsArchived: [
            ...new Set(stats.flatMap((s) => s.projectsArchived)),
          ].length,
          totalDocumentsArchived: stats.reduce(
            (sum, s) => sum + s.documentsArchived,
            0
          ),
          totalSizeArchived: stats.reduce((sum, s) => sum + s.totalSize, 0),
        },
      };
    } catch (error) {
      logger.error("Failed to get archival statistics:", error);
      throw new CustomError(
        `Failed to get archival statistics: ${error.message}`,
        500
      );
    }
  }

  parseTimeframe(timeframe) {
    const match = timeframe.match(/^(\d+)([dwmy])$/);
    if (!match) {
      throw new CustomError(
        'Invalid timeframe format. Use format like "30d", "4w", "12m", "1y"',
        400
      );
    }

    const [, number, unit] = match;
    const num = parseInt(number);

    switch (unit) {
      case "d":
        return num;
      case "w":
        return num * 7;
      case "m":
        return num * 30;
      case "y":
        return num * 365;
      default:
        throw new CustomError("Invalid timeframe unit", 400);
    }
  }

  getHealthStatus() {
    return {
      isRunning: this.isRunning,
      schedule: this.archivalSchedule,
      archivalDelayDays: this.archivalDelayDays,
      nextScheduledRun: this.scheduledJob
        ? this.scheduledJob.nextDates(1)[0]
        : null,
      lastRunStatus: "healthy",
    };
  }
}

module.exports = new DocumentArchivalService();
