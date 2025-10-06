const { v4: uuidv4 } = require("uuid");
const Logger = require("@leed-ai/logger");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const {
  getEventBus,
  OCR_EVENTS,
  serviceCommunicator,
} = require("@leed-ai/event-bus");
const { redis } = require("@leed-ai/database");
const OcrJob = require("../models/OcrJob");
const Project = require("../models/Project");
const Scorecard = require("../models/Scorecard");
// const Submission = require("../models/submission");

const logger = new Logger("ocr-controller");

class OcrController {
  constructor() {
    this.eventBus = null;
    this.activeStreams = new Map();
    this.initializeEventBus();

    this.verifyProjectAccess = this.verifyProjectAccess.bind(this);
    this.extractDocuments = this.extractDocuments.bind(this);
    this.getExtractionStatus = this.getExtractionStatus.bind(this);
    this.cancelExtraction = this.cancelExtraction.bind(this);
    this.getProjectOcrHistory = this.getProjectOcrHistory.bind(this);
    this.streamExtractionProgress = this.streamExtractionProgress.bind(this);
    this.handleProgressUpdate = this.handleProgressUpdate.bind(this);
    this.handleJobCompleted = this.handleJobCompleted.bind(this);
    this.handleJobFailed = this.handleJobFailed.bind(this);
    this.handleJobStarted = this.handleJobStarted.bind(this);
    this.handleJobCancelled = this.handleJobCancelled.bind(this);
    this.estimateProcessingTime = this.estimateProcessingTime.bind(this);
    this.calculateEstimatedCompletion =
      this.calculateEstimatedCompletion.bind(this);
    this.initializeEventBus = this.initializeEventBus.bind(this);
    this.sanitizeProgressData = this.sanitizeProgressData.bind(this);
    this.handleGenerateDocumentsStarted =
      this.handleGenerateDocumentsStarted.bind(this);
    this.handleGenerateDocumentsProgress =
      this.handleGenerateDocumentsProgress.bind(this);
    this.handleGenerateDocumentsCompleted =
      this.handleGenerateDocumentsCompleted.bind(this);
    this.handleGenerateDocumentsFailed =
      this.handleGenerateDocumentsFailed.bind(this);
    this.sendDocumentsEmail = this.sendDocumentsEmail.bind(this);
    this.extractScorecardData = this.extractScorecardData.bind(this);
    this.createScorecardAPi = this.createScorecardAPi.bind(this);
    this.getScorecardByProject = this.getScorecardByProject.bind(this);
    this.getScorecardStatus = this.getScorecardStatus.bind(this);
    this.createSubmission = this.createSubmission.bind(this);
    this.getSubmissionsByProject = this.getSubmissionsByProject.bind(this);
    this.getSubmissionById = this.getSubmissionById.bind(this);
  }

  sanitizeProgressData(data) {
    if (data === null || data === undefined) {
      return {};
    }

    if (typeof data !== "object") {
      return data;
    }

    try {
      return JSON.parse(
        JSON.stringify(data, (key, value) => {
          if (typeof value === "function") return "[Function]";
          if (typeof value === "undefined") return null;
          if (typeof value === "bigint") return value.toString();
          if (value instanceof Error) return value.message;
          if (value instanceof Date) return value.toISOString();
          return value;
        })
      );
    } catch (error) {
      logger.warn("Failed to sanitize progress data:", error.message);
      return {
        error: "Data serialization failed",
        timestamp: new Date().toISOString(),
      };
    }
  }

  async initializeEventBus() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();

      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_EXTRACT_STARTED,
        this.handleJobStarted.bind(this),
        { timeout: 60000 }
      );
      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_PROGRESS_UPDATE,
        this.handleProgressUpdate.bind(this),
        { timeout: 60000 }
      );
      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_COMPLETED,
        this.handleJobCompleted.bind(this),
        { timeout: 120000 }
      );
      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_FAILED,
        this.handleJobFailed.bind(this),
        { timeout: 60000 }
      );
      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_CANCEL_ACKNOWLEDGED,
        this.handleJobCancelled.bind(this),
        { timeout: 60000 }
      );

      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_GENERATE_DOCUMENTS_STARTED,
        this.handleGenerateDocumentsStarted.bind(this),
        { timeout: 60000 }
      );

      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_GENERATE_DOCUMENTS_PROGRESS,
        this.handleGenerateDocumentsProgress.bind(this),
        { timeout: 60000 }
      );

      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_GENERATE_DOCUMENTS_COMPLETED,
        this.handleGenerateDocumentsCompleted.bind(this),
        { timeout: 60000 }
      );

      await this.eventBus.subscribe(
        OCR_EVENTS.OCR_GENERATE_DOCUMENTS_FAILED,
        this.handleGenerateDocumentsFailed.bind(this),
        { timeout: 60000 }
      );

      logger.info("OCR Controller event bus initialized");
    } catch (error) {
      logger.error("Failed to initialize OCR event bus:", error);
    }
  }

  async getProjectDetails(projectId, organizationId) {
    const project = await Project.findOne({
      projectId,
      organizationId,
      isDeleted: false,
    }).select(
      "projectId name organizationId status guidelines version typology strategy createdBy assignedUsers assignedTeams"
    );
    if (!project) {
      throw new CustomError(
        "Project not found",
        404,
        ErrorCodes.RESOURCE_NOT_FOUND
      );
    }
    return project;
  }

  async extractDocuments(req, res, next) {
    try {
      const {
        projectId,
        files,
        categories,
        credits,
        options = { enable_summary: false },
      } = req.body;
      const { userId, organizationId } = req.user;

      logger.info("OCR extraction request received", {
        projectId,
        userId,
        organizationId,
        fileCount: Object.keys(files).length,
        categories,
        credits,
      });

      const project = await this.verifyProjectAccess(
        projectId,
        userId,
        organizationId,
        req.user.role
      );

      const jobId = uuidv4();

      const ocrJob = new OcrJob({
        jobId,
        projectId,
        userId,
        organizationId,
        files,
        categories,
        credits,
        options,
        status: "pending",
        createdAt: new Date(),
        metadata: {
          userAgent: req.get("User-Agent"),
          ipAddress: req.ip,
        },
      });

      await ocrJob.save();

      const ocrRequestEvent = {
        jobId,
        projectId,
        userId,
        organizationId,
        files,
        categories,
        credits,
        enable_summary: options.enable_summary,
        project,
        metadata: {
          source: "project-service",
          timestamp: new Date().toISOString(),
          correlationId: req.id,
        },
      };

      await this.eventBus.publish(
        OCR_EVENTS.OCR_EXTRACT_REQUEST,
        ocrRequestEvent,
        {
          source: "project-service",
          correlationId: req.id,
        }
      );

      logger.info("OCR extraction job created", { jobId, projectId, userId });

      res.status(202).json({
        success: true,
        message: "OCR extraction initiated",
        data: {
          ...ocrRequestEvent,
          status: "pending",
          estimatedDuration: this.estimateProcessingTime(
            Object.keys(files).length
          ),
          streamUrl: `/api/projects/ocr/stream/${jobId}`,
          statusUrl: `/api/projects/ocr/status/${jobId}`,
        },
      });
    } catch (error) {
      logger.error("OCR extraction failed:", error);
      next(error);
    }
  }

  async getExtractionStatus(req, res, next) {
    try {
      const { jobId } = req.params;
      const { userId, organizationId } = req.user;

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
      });

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      const progressKey = `ocr:progress:${jobId}`;
      const progressData = await redis.get(progressKey);

      let progress = ocrJob.progress;
      if (progressData) {
        try {
          progress = JSON.parse(progressData);
        } catch (parseError) {
          logger.warn("Failed to parse progress data from Redis:", parseError);
        }
      }

      res.json({
        success: true,
        data: {
          jobId: ocrJob.jobId,
          projectId: ocrJob.projectId,
          status: ocrJob.status,
          documents_generation_status: ocrJob.documents_generation_status,
          documents: ocrJob.documents ?? null,
          progress,
          result: this.filterResultData(ocrJob.result),
          error: ocrJob.error,
          createdAt: ocrJob.createdAt,
          completedAt: ocrJob.completedAt,
          estimatedCompletion: this.calculateEstimatedCompletion(
            ocrJob,
            progress
          ),
        },
      });
    } catch (error) {
      logger.error("Get OCR status failed:", error);
      next(error);
    }
  }

  async cancelExtraction(req, res, next) {
    try {
      const { jobId } = req.params;
      const { userId, organizationId } = req.user;

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
      });

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      if (!["pending", "processing"].includes(ocrJob.status)) {
        throw new CustomError(
          "Cannot cancel job in current status",
          400,
          ErrorCodes.INVALID_OPERATION
        );
      }

      ocrJob.status = "cancelled";
      ocrJob.completedAt = new Date();
      await ocrJob.save();

      await this.eventBus.publish(
        OCR_EVENTS.OCR_EXTRACT_CANCELLED,
        {
          jobId,
          userId,
          reason: "user_cancelled",
        },
        {
          source: "project-service",
          correlationId: req.id,
        }
      );

      logger.info("OCR job cancelled", { jobId, userId });

      res.json({
        success: true,
        message: "OCR extraction cancelled",
        data: {
          jobId,
          status: "cancelled",
        },
      });
    } catch (error) {
      logger.error("Cancel OCR extraction failed:", error);
      next(error);
    }
  }

  async getProjectOcrHistory(req, res, next) {
    try {
      const { projectId } = req.params;
      const { page = 1, limit = 20, status, startDate, endDate } = req.query;
      const { userId, organizationId } = req.user;

      await this.verifyProjectAccess(
        projectId,
        userId,
        organizationId,
        req.user.role
      );

      // Fallback to local database for now until OCR service DB queries are fixed
      logger.info(
        `Getting OCR history for project ${projectId} from local database`,
        {
          userId,
          organizationId,
          page,
          limit,
          status,
          startDate,
          endDate,
        }
      );

      const filter = { projectId };

      if (status) {
        filter.status = status;
      }

      if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) filter.createdAt.$gte = new Date(startDate);
        if (endDate) filter.createdAt.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { createdAt: -1 },
        populate: {
          path: "userId",
          select: "fullName email",
        },
      };

      const result = await OcrJob.paginate(filter, options);

      logger.info(`OCR history retrieved successfully from local database`, {
        projectId,
        totalJobs: result.totalDocs,
        currentPage: result.page,
        totalPages: result.totalPages,
      });

      res.json({
        success: true,
        data: {
          jobs: result.docs,
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.totalDocs,
            pages: result.totalPages,
            hasNextPage: result.hasNextPage,
            hasPrevPage: result.hasPrevPage,
          },
        },
      });
    } catch (error) {
      logger.error("Get OCR history failed:", error);
      next(error);
    }
  }

  async streamExtractionProgress(req, res, next) {
    try {
      const { jobId } = req.params;
      const { userId, organizationId } = req.user;

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
      });

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Cache-Control",
      });

      if (!this.activeStreams.has(jobId)) {
        this.activeStreams.set(jobId, new Set());
      }
      this.activeStreams.get(jobId).add(res);

      const initialData = {
        jobId,
        status: ocrJob.status,
        progress: ocrJob.progress || {
          percentage: 0,
          currentFile: null,
          totalFiles: 0,
          processedFiles: 0,
        },
      };

      res.write(`data: ${JSON.stringify(initialData)}\n\n`);

      req.on("close", () => {
        const jobStreams = this.activeStreams.get(jobId);
        if (jobStreams) {
          jobStreams.delete(res);
          if (jobStreams.size === 0) {
            this.activeStreams.delete(jobId);
          }
        }
        logger.debug("SSE connection closed for job:", jobId);
      });

      const keepAlive = setInterval(() => {
        if (res.writableEnded) {
          clearInterval(keepAlive);
          return;
        }
        res.write(": keep-alive\n\n");
      }, 30000);

      req.on("close", () => {
        clearInterval(keepAlive);
      });
    } catch (error) {
      logger.error("Stream OCR progress failed:", error);
      next(error);
    }
  }

  getErrorMessage(error) {
    if (typeof error === "string") {
      return error;
    }
    if (error && typeof error.message === "string") {
      return error.message;
    }
    if (error && typeof error.toString === "function") {
      return error.toString();
    }
    return JSON.stringify(error);
  }

  async retryDatabaseOperation(operation, operationName, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        const isNetworkError =
          error.name === "MongoNetworkError" ||
          error.name === "MongoPoolClearedError" ||
          error.code === "ENETUNREACH";

        if (isNetworkError && attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
          const errorMsg = this.getErrorMessage(error);
          logger.warn(
            `Database operation "${operationName}" failed (attempt ${attempt}/${maxRetries}), retrying in ${delay}ms: ${errorMsg}`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        const errorMsg = this.getErrorMessage(error);
        logger.error(
          `Database operation "${operationName}" failed after ${attempt} attempts: ${errorMsg}`
        );
        throw error;
      }
    }
  }

  async handleProgressUpdate(eventData) {
    try {
      logger.debug("Progress update event received:", {
        eventData: JSON.stringify(eventData, null, 2),
      });

      let data;
      if (eventData.data && typeof eventData.data === "object") {
        data = eventData.data;
      } else if (eventData.jobId || eventData.status || eventData.progress) {
        data = eventData;
      } else {
        logger.warn("Unknown event format for progress update:", eventData);
        return;
      }

      const { jobId, status, progress, result, metadata } = data;

      if (!jobId) {
        logger.error("Progress update event received with null jobId", {
          data: JSON.stringify(data, null, 2),
          eventData: JSON.stringify(eventData, null, 2),
        });
        return;
      }

      const currentJob = await this.retryDatabaseOperation(async () => {
        return await OcrJob.findOne({ jobId });
      }, `find job ${jobId} for progress update`);

      const updateFields = {
        progress,
        updatedAt: new Date(),
        ...(metadata && { metadata: { ...metadata } }),
      };

      if (result && currentJob) {
        const filteredResult = this.filterResultData(result);
        updateFields.result = {
          ...currentJob.result,
          ...filteredResult,
        };
      }

      if (
        currentJob &&
        !["completed", "failed", "cancelled"].includes(currentJob.status)
      ) {
        updateFields.status = status;
      }

      await this.retryDatabaseOperation(async () => {
        return await OcrJob.findOneAndUpdate({ jobId }, updateFields);
      }, `update progress for job ${jobId}`);

      const progressKey = `ocr:progress:${jobId}`;
      try {
        const progressData = this.sanitizeProgressData(progress);
        const serializedProgress = JSON.stringify(progressData);
        await redis.setex(progressKey, 3600, serializedProgress);
      } catch (redisError) {
        logger.warn("Failed to cache progress to Redis:", {
          jobId,
          error: redisError.message,
          progressType: typeof progress,
        });
      }

      const jobStreams = this.activeStreams.get(jobId);
      if (jobStreams && jobStreams.size > 0) {
        const updateData = {
          jobId,
          status,
          progress: {
            ...progress,
            steps: progress?.detailedSteps || {},
            lastUpdateTime: new Date().toISOString(),
            phaseDetails: progress?.detailedSteps?.processingDetails || {},
          },
          ...(result && { result }),
          timestamp: new Date().toISOString(),
        };

        jobStreams.forEach((res) => {
          if (!res.writableEnded) {
            try {
              res.write(`data: ${JSON.stringify(updateData)}\n\n`);
            } catch (error) {
              logger.warn("Failed to send SSE update:", error);
              jobStreams.delete(res);
            }
          }
        });
      }

      logger.debug("OCR progress updated", {
        jobId,
        status,
        progress: progress?.percentage || "unknown",
        currentStep: progress?.detailedSteps?.currentStep || "unknown",
        currentCredit: progress?.currentCredit || "none",
        processedCredits: progress?.processedCredits || 0,
        totalCredits: progress?.totalCredits || 0,
        phase: progress?.detailedSteps?.processingDetails?.phase || "unknown",
      });
    } catch (error) {
      logger.error("Handle progress update failed:", error);
    }
  }

  async handleJobCompleted(eventData) {
    try {
      logger.debug("Job completed event received:", {
        eventData: JSON.stringify(eventData, null, 2),
      });

      console.log("eventData", eventData);

      let data;
      if (eventData.data && typeof eventData.data === "object") {
        data = eventData.data;
      } else if (eventData.jobId || eventData.result) {
        data = eventData;
      } else {
        logger.warn("Unknown event format for job completed:", eventData);
        return;
      }

      const { jobId, projectId, result, metadata } = data;

      if (!jobId) {
        logger.error("Job completion event received with null jobId", {
          data: JSON.stringify(data, null, 2),
          eventData: JSON.stringify(eventData, null, 2),
        });
        return;
      }

      console.log("try to get projectId", data);

      const filteredResult = this.filterResultData(result);
      await this.createScorecard(projectId, result);
      await this.retryDatabaseOperation(async () => {
        return await OcrJob.findOneAndUpdate(
          { jobId },
          {
            status: "completed",
            result: filteredResult,
            completedAt: new Date(),
            ...(metadata && { metadata: { ...metadata } }),
          }
        );
      }, `update job ${jobId} to completed`);

      const jobStreams = this.activeStreams.get(jobId);
      if (jobStreams && jobStreams.size > 0) {
        const finalData = {
          jobId,
          status: "completed",
          result: filteredResult,
          timestamp: new Date().toISOString(),
        };

        jobStreams.forEach((res) => {
          if (!res.writableEnded) {
            try {
              res.write(`data: ${JSON.stringify(finalData)}\n\n`);
              res.end();
            } catch (error) {
              logger.warn("Failed to send final SSE update:", error);
            }
          }
        });

        this.activeStreams.delete(jobId);
      }

      const progressKey = `ocr:progress:${jobId}`;
      await redis.del(progressKey);

      logger.info("OCR job completed", { jobId });
    } catch (error) {
      logger.error("Handle job completed failed:", error);
    }
  }

  async handleJobFailed(eventData) {
    try {
      logger.debug("Job failed event received:", {
        eventData: JSON.stringify(eventData, null, 2),
      });

      let data;
      if (eventData.data && typeof eventData.data === "object") {
        data = eventData.data;
      } else if (eventData.jobId || eventData.error) {
        data = eventData;
      } else {
        logger.warn("Unknown event format for job failed:", eventData);
        return;
      }

      const { jobId, error, metadata } = data;

      await this.retryDatabaseOperation(async () => {
        return await OcrJob.findOneAndUpdate(
          { jobId },
          {
            status: "failed",
            error,
            completedAt: new Date(),
            ...(metadata && { metadata: { ...metadata } }),
          }
        );
      }, `update job ${jobId} to failed`);

      const jobStreams = this.activeStreams.get(jobId);
      if (jobStreams && jobStreams.size > 0) {
        const errorData = {
          jobId,
          status: "failed",
          error,
          timestamp: new Date().toISOString(),
        };

        jobStreams.forEach((res) => {
          if (!res.writableEnded) {
            try {
              res.write(`data: ${JSON.stringify(errorData)}\n\n`);
              res.end();
            } catch (error) {
              logger.warn("Failed to send error SSE update:", error);
            }
          }
        });

        this.activeStreams.delete(jobId);
      }

      logger.error("OCR job failed", { jobId, error });
    } catch (error) {
      logger.error("Handle job failed event failed:", error);
    }
  }

  async handleJobStarted(eventData) {
    try {
      logger.debug("Job started event received:", {
        eventData: JSON.stringify(eventData, null, 2),
      });

      let data;
      if (eventData.data && typeof eventData.data === "object") {
        data = eventData.data;
      } else if (eventData.jobId || eventData.status) {
        data = eventData;
      } else {
        logger.warn("Unknown event format for job started:", eventData);
        return;
      }

      const { jobId, status, timestamp } = data;

      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          status: "processing",
          updatedAt: new Date(),
          progress: {
            percentage: 0,
            stage: "initializing",
            currentFile: null,
            totalFiles: 0,
            processedFiles: 0,
          },
        }
      );

      const jobStreams = this.activeStreams.get(jobId);
      if (jobStreams && jobStreams.size > 0) {
        const updateData = {
          jobId,
          status: "processing",
          progress: { percentage: 0, stage: "initializing" },
          timestamp: new Date().toISOString(),
        };

        jobStreams.forEach((res) => {
          if (!res.writableEnded) {
            try {
              res.write(`data: ${JSON.stringify(updateData)}\n\n`);
            } catch (error) {
              logger.warn("Failed to send start SSE update:", error);
              jobStreams.delete(res);
            }
          }
        });
      }

      logger.info("OCR job started", { jobId });
    } catch (error) {
      logger.error("Handle job started event failed:", error);
    }
  }

  async handleJobCancelled(eventData) {
    try {
      logger.debug("Job cancelled event received:", {
        eventData: JSON.stringify(eventData, null, 2),
      });

      let data;
      if (eventData.data && typeof eventData.data === "object") {
        data = eventData.data;
      } else if (eventData.jobId) {
        data = eventData;
      } else {
        logger.warn("Unknown event format for job cancelled:", eventData);
        return;
      }

      const { jobId } = data;

      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          status: "cancelled",
          completedAt: new Date(),
        }
      );

      const jobStreams = this.activeStreams.get(jobId);
      if (jobStreams && jobStreams.size > 0) {
        const cancelData = {
          jobId,
          status: "cancelled",
          timestamp: new Date().toISOString(),
        };

        jobStreams.forEach((res) => {
          if (!res.writableEnded) {
            try {
              res.write(`data: ${JSON.stringify(cancelData)}\n\n`);
              res.end();
            } catch (error) {
              logger.warn("Failed to send cancel SSE update:", error);
            }
          }
        });

        this.activeStreams.delete(jobId);
      }

      logger.info("OCR job cancelled", { jobId });
    } catch (error) {
      logger.error("Handle job cancelled event failed:", error);
    }
  }

  async verifyProjectAccess(
    projectId,
    userId,
    organizationId,
    userRole = null
  ) {
    try {
      logger.info("Verifying project access", {
        projectId,
        userId,
        organizationId,
        userRole,
      });

      if (!projectId || !userId || !organizationId) {
        logger.warn("Access verification missing required identifiers", {
          projectIdPresent: !!projectId,
          userIdPresent: !!userId,
          organizationIdPresent: !!organizationId,
        });
        throw new CustomError(
          "Invalid access verification request",
          400,
          ErrorCodes.VALIDATION_ERROR
        );
      }

      const project = await this.getProjectDetails(projectId, organizationId);

      if (!project) {
        logger.error("Project not found during access verification", {
          projectId,
          userId,
          organizationId,
        });
        throw new CustomError(
          "Project not found",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      // Block deleted/archived/cancelled projects for processing flows
      if (["archived", "cancelled"].includes(project.status)) {
        logger.warn("Project not accessible due to status", {
          projectId: project.projectId,
          status: project.status,
        });
        throw new CustomError(
          "Project is not accessible in its current status",
          403,
          ErrorCodes.AUTHORIZATION_ERROR
        );
      }

      // Organization gate: org must match
      if (String(project.organizationId) !== String(organizationId)) {
        logger.warn("Organization mismatch for project access", {
          projectOrg: project.organizationId,
          requesterOrg: organizationId,
        });
        throw new CustomError(
          "Project access denied (organization mismatch)",
          403,
          ErrorCodes.AUTHORIZATION_ERROR
        );
      }

      // Admin and Super Admin have full access to all projects in their organization
      if (userRole === "admin" || userRole === "super_admin") {
        logger.info("Access granted: admin/super_admin role", {
          projectId,
          userId,
          userRole,
        });
        return project;
      }

      // Project creator always allowed
      if (String(project.createdBy) === String(userId)) {
        logger.info("Access granted: project creator", { projectId });
        return project;
      }

      // Normalize collections
      const assignedUsers = Array.isArray(project.assignedUsers)
        ? project.assignedUsers
        : [];
      const assignedTeams = Array.isArray(project.assignedTeams)
        ? project.assignedTeams
        : [];

      // If explicit user assignments exist, enforce them first
      if (assignedUsers.length > 0) {
        const member = assignedUsers.find(
          (u) => String(u.userId) === String(userId)
        );
        if (!member) {
          logger.warn(
            "User not assigned to project (explicit assignments present)",
            { projectId, userId }
          );
          throw new CustomError(
            "Project access denied",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          );
        }

        const accepted = new Set(["read", "write", "manage_users", "delete"]);
        const granted = (member.permissions || []).filter((p) =>
          accepted.has(p)
        );
        if (granted.length === 0) {
          logger.warn("Assigned user lacks required permissions", {
            projectId,
            userId,
            role: member.role,
          });
          throw new CustomError(
            "Insufficient project permissions",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          );
        }

        logger.info("Access granted via assigned user permissions", {
          projectId,
          userId,
          role: member.role,
          grantedPermissions: granted,
        });
        return project;
      }

      // If team assignments exist, enforce team membership
      if (assignedTeams.length > 0) {
        const userTeamIds = await this.getUserTeamIdsSafe(userId);
        const projectTeamIds = assignedTeams.map((t) => String(t.teamId));
        const hasTeamAccess = userTeamIds.some((id) =>
          projectTeamIds.includes(String(id))
        );

        if (!hasTeamAccess) {
          logger.warn("Access denied: user not in any assigned team", {
            projectId,
            userId,
            assignedTeams: projectTeamIds,
          });
          throw new CustomError(
            "Project access denied (team membership)",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          );
        }

        // Team membership grants read-only style access in this context
        logger.info("Access granted via team membership", {
          projectId,
          userId,
        });
        return project;
      }

      // No explicit assignments → allow members of the same org
      logger.info(
        "Access granted: same-organization and no explicit assignments",
        {
          projectId,
          organizationId,
        }
      );
      return project;
    } catch (error) {
      if (error instanceof CustomError) throw error;
      logger.error("Unexpected error during project access verification", {
        projectId,
        userId,
        organizationId,
        userRole,
        error: error.message,
      });
      throw new CustomError(
        "Failed to verify project access",
        500,
        ErrorCodes.INTERNAL_SERVER_ERROR
      );
    }
  }

  // Best-effort team membership lookup; returns [] if not available
  async getUserTeamIdsSafe(userId) {
    try {
      // Placeholder: integrate with auth-service to fetch user teams if needed
      // Example: call AUTH_SERVICE_URL with a service token to retrieve team IDs
      return [];
    } catch (error) {
      logger.warn("Failed to resolve user team IDs", {
        userId,
        error: error.message,
      });
      return [];
    }
  }

  estimateProcessingTime(fileCount) {
    const estimatedMinutes = Math.ceil((fileCount * 30) / 60);
    return {
      estimated: estimatedMinutes,
      unit: "minutes",
      message: `Estimated processing time: ${estimatedMinutes} minute(s)`,
    };
  }

  calculateEstimatedCompletion(ocrJob, progress) {
    if (!progress || progress.percentage === 0) {
      return null;
    }

    try {
      const jobCreatedAt = new Date(ocrJob.createdAt);
      if (isNaN(jobCreatedAt.getTime())) {
        logger.warn("Invalid createdAt timestamp for job", ocrJob.jobId);
        return null;
      }

      const elapsed = new Date() - jobCreatedAt;
      const totalEstimated = elapsed / (progress.percentage / 100);
      const remaining = Math.max(0, totalEstimated - elapsed);

      const estimatedCompletionTime = new Date(Date.now() + remaining);
      if (isNaN(estimatedCompletionTime.getTime())) {
        logger.warn(
          "Invalid estimated completion time calculated for job",
          ocrJob.jobId
        );
        return null;
      }

      return {
        estimatedCompletion: estimatedCompletionTime.toISOString(),
        remainingMs: remaining,
      };
    } catch (error) {
      logger.error("Error calculating estimated completion:", error);
      return null;
    }
  }

  filterResultData(result) {
    if (!result || typeof result !== "object") {
      return result;
    }

    const filteredResult = { ...result };
    let filteredFieldsCount = 0;

    const unwantedRootFields = [
      // "leed_conditions",
      // "parsed_content",
      // "parsed_result",
      // "raw_parsed_result",
      // "content_processing_results",
      // "PostVerificationDocumentGenerator_error",
      // "score_calculation_metadata",
      // "breakdown",
    ];

    unwantedRootFields.forEach((field) => {
      if (filteredResult[field]) {
        delete filteredResult[field];
        filteredFieldsCount++;
      }
    });

    if (filteredResult.leedAnalysis?.categories) {
      Object.keys(filteredResult.leedAnalysis.categories).forEach(
        (categoryKey) => {
          const category = filteredResult.leedAnalysis.categories[categoryKey];
          if (category.credit_results) {
            category.credit_results = category.credit_results.map((credit) => {
              const filteredCredit = { ...credit };

              if (filteredCredit.result) {
                const unwantedCreditFields = [
                  // "parsed_content",
                  // "raw_parsed_result",
                  // "parsed_result",
                  // "content_processing_results",
                  // "PostVerificationDocumentGenerator_error",
                  // "score_calculation_metadata",
                  // "breakdown",
                ];

                unwantedCreditFields.forEach((field) => {
                  if (filteredCredit.result[field]) {
                    delete filteredCredit.result[field];
                    filteredFieldsCount++;
                  }
                });
              }

              return filteredCredit;
            });
          }
        }
      );
    }

    if (filteredFieldsCount > 0) {
      logger.debug(
        `Filtered ${filteredFieldsCount} unwanted fields from result data`
      );
    }

    return filteredResult;
  }

  async generateDocuments(req, res, next) {
    try {
      const { jobId } = req.params;
      const { userId, organizationId } = req.user;

      logger.info("Document generation request received", {
        jobId,
        userId,
        organizationId,
      });

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
        status: "completed",
      }).select(
        "jobId userId organizationId files status progress result projectId"
      );

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found.",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      if (ocrJob.status !== "completed") {
        throw new CustomError(
          "OCR job is not completed, please wait for the job to complete.",
          400,
          ErrorCodes.INVALID_OPERATION
        );
      }

      logger.info("Document generation going to verify project access");

      const project = await this.verifyProjectAccess(
        ocrJob.projectId,
        userId,
        organizationId,
        req.user.role
      );

      const requestEvent = { ocrJob, project };

      logger.info("Document generation request event", requestEvent);

      await this.eventBus.publish(
        OCR_EVENTS.OCR_GENERATE_DOCUMENTS_REQUEST,
        requestEvent,
        {
          source: "project-service",
          correlationId: req.id,
        }
      );

      logger.info("Document generation job created", { jobId, userId });

      res.status(202).json({
        success: true,
        message: "Document generation initiated",
        data: requestEvent,
      });
    } catch (error) {
      logger.error("Document generation failed:", error);
      next(error);
    }
  }

  async createScorecardAPi(req, res, next) {
    try {
      const { leedAnalysis, projectId } = req.body;

      const scorecard = await this.createScorecard(projectId, { leedAnalysis });

      console.log("scorecard", JSON.stringify(scorecard, null, 2));

      res.status(202).json({ projectId, scorecard });
    } catch (error) {
      logger.error("Document generation failed:", error);
      next(error);
    }
  }

  async createScorecard(projectId, result) {
    try {
      logger.info("Creating scorecard from OCR result", {
        projectId,
        hasLeedAnalysis: !!result?.leedAnalysis,
        hasCategories: !!result?.leedAnalysis?.categories,
      });

      if (!result?.leedAnalysis) {
        logger.warn("No LEED analysis found in result", { projectId });
        return null;
      }

      // Extract minimal scorecard data
      const scorecardData = this.extractScorecardData(result.leedAnalysis);

      if (!scorecardData || Object.keys(scorecardData).length === 0) {
        logger.warn("No valid scorecard data extracted", { projectId });
        return null;
      }

      logger.info("Scorecard data extracted to be upserted", {
        scorecardData,
        projectId,
      });

      const final = await this.upsertScorecard(projectId, scorecardData);

      return final;
    } catch (error) {
      logger.error("Error creating scorecard:", error, {
        projectId,
        errorMessage: error.message,
        stack: error.stack,
      });
      throw new CustomError(
        "Failed to create scorecard",
        500,
        ErrorCodes.INTERNAL_SERVER_ERROR
      );
    }
  }

  extractScorecardData(leedAnalysis) {
    try {
      logger.info("Extracting minimal scorecard data from LEED analysis", {
        hasCategories: !!leedAnalysis?.categories,
        overallScore: leedAnalysis?.overallScore,
        completionPercentage: leedAnalysis?.completionPercentage,
      });

      if (!leedAnalysis || !leedAnalysis.categories) {
        logger.warn("No categories found in LEED analysis");
        return {};
      }

      const scorecard = {};

      // Process each category
      Object.entries(leedAnalysis.categories).forEach(
        ([categoryCode, categoryData]) => {
          logger.info(`Processing category: ${categoryCode}`, {
            totalCredits: categoryData.total_credits,
            totalPointsEarned: categoryData.total_points_earned,
            totalPointsAvailable: categoryData.total_points_available,
          });

          // Create minimal category structure with only credits
          scorecard[categoryCode] = {};

          // Process credits within the category
          if (
            categoryData.credit_results &&
            Array.isArray(categoryData.credit_results)
          ) {
            categoryData.credit_results.forEach((creditResult) => {
              const creditCode = creditResult.credit_code;

              // Try multiple possible locations for points data
              let pointsTargeted = 0;
              let pointsAchieved = 0;

              logger.info(`Processing credit: ${creditCode}`, {
                creditResult: JSON.stringify(creditResult, null, 2),
              });

              // PRIORITY 1: Check for compliance status and convert to achieved points
              if (creditResult.compliance_status !== undefined) {
                // Extract targeted points from credit information
                pointsTargeted = creditResult.credit?.points || 0;

                // Use explicit points_achieved if available, otherwise convert from compliance status
                if (creditResult.points_achieved !== undefined) {
                  pointsAchieved = creditResult.points_achieved;
                } else if (creditResult.compliance_status === "Compliant") {
                  pointsAchieved = pointsTargeted;
                } else if (
                  creditResult.compliance_status === "Partially Compliant"
                ) {
                  pointsAchieved = Math.ceil(pointsTargeted * 0.5);
                } else {
                  pointsAchieved = 0;
                }

                logger.info(
                  `Converted compliance to points: status=${creditResult.compliance_status}, targeted=${pointsTargeted}, achieved=${pointsAchieved}`
                );
              }
              // PRIORITY 2: Check for analysis result with status
              else if (creditResult.analysis?.overall_status !== undefined) {
                pointsTargeted = creditResult.credit?.points || 0;

                const status = creditResult.analysis.overall_status;
                if (creditResult.analysis.points_achieved !== undefined) {
                  pointsAchieved = creditResult.analysis.points_achieved;
                } else if (status === "Compliant" || status === "Achieved") {
                  pointsAchieved = pointsTargeted;
                } else if (
                  status === "Partially Compliant" ||
                  status.includes("Partial")
                ) {
                  pointsAchieved = Math.ceil(pointsTargeted * 0.5);
                } else {
                  pointsAchieved = 0;
                }

                logger.info(
                  `Converted analysis status to points: status=${status}, targeted=${pointsTargeted}, achieved=${pointsAchieved}`
                );
              }
              // PRIORITY 3: Check post-processed structure
              else if (creditResult.result?.pointsTargeted !== undefined) {
                pointsTargeted = creditResult.result.pointsTargeted;
                pointsAchieved = creditResult.result.pointsAchieved || 0;
                logger.info(
                  `Found points in result: targeted=${pointsTargeted}, achieved=${pointsAchieved}`
                );
              }
              // PRIORITY 4: Check original structure as fallback
              else if (creditResult.credit?.points !== undefined) {
                pointsTargeted = creditResult.credit.points;
                pointsAchieved = creditResult.scorecard?.points_achieved || 0;
                logger.info(
                  `Found points in credit: targeted=${pointsTargeted}, achieved=${pointsAchieved}`
                );
              }
              // PRIORITY 5: Check if points are directly in creditResult
              else if (creditResult.pointsTargeted !== undefined) {
                pointsTargeted = creditResult.pointsTargeted;
                pointsAchieved = creditResult.pointsAchieved || 0;
                logger.info(
                  `Found points directly: targeted=${pointsTargeted}, achieved=${pointsAchieved}`
                );
              }

              // Add credit directly to category with only points data
              scorecard[categoryCode][creditCode] = {
                points_targeted: pointsTargeted,
                points_achieved: pointsAchieved,
              };

              logger.info(`Credit ${creditCode} processed:`, {
                points_targeted: pointsTargeted,
                points_achieved: pointsAchieved,
              });
            });
          }
        }
      );

      logger.info("Minimal scorecard data extraction completed", scorecard);

      return scorecard;
    } catch (error) {
      logger.error("Error extracting minimal scorecard data:", error);
      throw new CustomError(
        "Failed to extract minimal scorecard data",
        500,
        ErrorCodes.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Upsert minimal scorecard fields for a project.
   * Builds $set paths for each category/credit and performs an atomic upsert.
   * Adds detailed logs and retries update-only on duplicate key races.
   */
  async upsertScorecard(projectId, incomingScorecard) {
    const normalizedProjectId = String(projectId || "").trim();
    const set = {};
    for (const [cat, credits] of Object.entries(incomingScorecard || {})) {
      for (const [credit, vals] of Object.entries(credits || {})) {
        set[`scorecard.${cat}.${credit}.points_targeted`] =
          Number(vals.points_targeted) || 0;
        set[`scorecard.${cat}.${credit}.points_achieved`] =
          Number(vals.points_achieved) || 0;
      }
    }

    if (Object.keys(set).length === 0) {
      logger.warn("Upsert skipped: no scorecard fields to set", {
        projectId: normalizedProjectId,
      });
      return null;
    }

    const update = {
      $set: set,
      $setOnInsert: { projectId: normalizedProjectId },
    };

    try {
      const result = await Scorecard.updateOne(
        { projectId: normalizedProjectId },
        update,
        { upsert: true }
      );

      const summary = {
        projectId: normalizedProjectId,
        matchedCount: result?.matchedCount,
        modifiedCount: result?.modifiedCount,
        upsertedId: result?.upsertedId || null,
      };

      if (summary.upsertedId) {
        logger.info("Scorecard upsert resulted in insert", summary);
      } else {
        logger.info("Scorecard upsert resulted in update", summary);
      }

      return result;
    } catch (error) {
      // Handle duplicate key error if a concurrent insert won the race
      if (error && (error.code === 11000 || error.code === 11001)) {
        logger.warn(
          "Duplicate key during scorecard upsert; retrying as update",
          {
            projectId: normalizedProjectId,
            errorMessage: error.message,
          }
        );
        const retry = await Scorecard.updateOne(
          { projectId: normalizedProjectId },
          { $set: set },
          { upsert: false }
        );
        logger.info("Scorecard update after duplicate key", {
          projectId: normalizedProjectId,
          matchedCount: retry?.matchedCount,
          modifiedCount: retry?.modifiedCount,
        });
        return retry;
      }
      logger.error("Scorecard upsert failed", {
        projectId: normalizedProjectId,
        errorMessage: error?.message,
      });
      throw error;
    }
  }

  async handleGenerateDocumentsStarted(eventData) {
    try {
      logger.info("Document generation started", eventData);
      const {
        metadata,
        jobId,
        projectId,
        organizationId,
        documents_generation_status,
      } = eventData;

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ projectId }, { organizationId }],
        status: "completed",
      }).select("jobId projectId organizationId");

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found.",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      logger.info(
        `Document generation status ${eventData.documents_generation_status} for job ${jobId}`
      );

      ocrJob.documents_generation_status =
        eventData.documents_generation_status;
      await ocrJob.save();
    } catch (error) {
      logger.error("Document generation started failed:", error);
    }
  }

  async handleGenerateDocumentsProgress(eventData) {
    try {
      logger.info("Document generation progress", eventData);
    } catch (error) {
      logger.error("Document generation progress failed:", error);
    }
  }

  async handleGenerateDocumentsCompleted(eventData) {
    try {
      logger.info("Document generation completed", eventData);
      const { jobId, projectId, organizationId } = eventData;
      const documents_generation_status =
        eventData.documents_generation_status ||
        eventData.metadata?.documents_generation_status ||
        "completed";
      const documents = eventData.documents || eventData.metadata?.documents;

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ projectId }, { organizationId }],
        status: "completed",
      }).select("jobId projectId organizationId");

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found.",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      logger.info(
        `Document generation status ${eventData.documents_generation_status} for job ${jobId}`
      );

      ocrJob.documents_generation_status = documents_generation_status;

      const sourceDocs = documents || {};
      const categorizedCredits = sourceDocs.categorized_credits || {};
      const creditsIndex = sourceDocs.credits || {};

      const documentsByCategory = {};
      const normalize = (list) =>
        Array.isArray(list)
          ? list.map((item) => ({
            ...item,
            url: item.cloud_url,
            sas_url: item.sas_url,
          }))
          : [];

      const addCreditDocs = (categoryCode, creditCode, creditEntry) => {
        const docSection = creditEntry?.documents || creditEntry || {};
        if (!documentsByCategory[categoryCode])
          documentsByCategory[categoryCode] = {};
        documentsByCategory[categoryCode][creditCode] = {
          gaps: normalize(docSection.gaps),
          suggestions: normalize(docSection.suggestions),
          submissions: normalize(docSection.submissions),
          scorecard: normalize(docSection.scorecard),
        };
      };

      if (
        Object.keys(categorizedCredits).length > 0 &&
        Object.keys(creditsIndex).length > 0
      ) {
        for (const [categoryCode, creditsOfCategory] of Object.entries(
          categorizedCredits
        )) {
          for (const creditCode of Object.keys(creditsOfCategory || {})) {
            const creditData = creditsIndex[creditCode];
            if (!creditData) {
              logger.warn("Missing documents for credit in completed event", {
                jobId,
                categoryCode,
                creditCode,
              });
              continue;
            }
            addCreditDocs(categoryCode, creditCode, creditData);
          }
        }
      } else if (Object.keys(creditsIndex).length > 0) {
        // New shape: credits is category -> credit -> entry
        for (const [maybeCategory, maybeCredits] of Object.entries(
          creditsIndex
        )) {
          if (maybeCredits && typeof maybeCredits === "object") {
            const creditCodes = Object.keys(maybeCredits);
            const looksLikeCategory = creditCodes.some(
              (key) => typeof maybeCredits[key] === "object"
            );
            if (looksLikeCategory) {
              const categoryCode = maybeCategory;
              for (const creditCode of creditCodes) {
                addCreditDocs(
                  categoryCode,
                  creditCode,
                  maybeCredits[creditCode]
                );
              }
            } else {
              // Fallback: treat top-level as credit codes without category, bucket under "uncategorized"
              for (const creditCode of Object.keys(creditsIndex)) {
                addCreditDocs(
                  "uncategorized",
                  creditCode,
                  creditsIndex[creditCode]
                );
              }
              break;
            }
          }
        }
      }

      ocrJob.documents = documentsByCategory;
      await ocrJob.save();

      logger.debug("Document generation completed result:", {
        eventData: JSON.stringify(eventData.documents, null, 2),
      });
    } catch (error) {
      logger.error("Document generation completed failed:", error);
    }
  }

  async handleGenerateDocumentsFailed(eventData) {
    try {
      logger.info("Document generation failed", { eventData });
    } catch (error) {
      logger.error("Document generation failed:", error);
    }
  }

  async sendDocumentsEmail(req, res, next) {
    try {
      const startTime = Date.now();
      const correlationId = uuidv4();

      logger.info("🚀 Document email request initiated", {
        correlationId,
        requestBody: req.body,
        userId: req.user?.userId,
        organizationId: req.user?.organizationId,
        timestamp: new Date().toISOString(),
      });

      const { jobId, to, cc = [], subject, message } = req.body;
      const { userId, organizationId } = req.user;

      // Validate required fields
      if (!jobId) {
        logger.error("❌ Missing required field: jobId", { correlationId });
        return next(
          new CustomError(
            "Job ID is required",
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      if (!to || (Array.isArray(to) && to.length === 0)) {
        logger.error("❌ Missing or empty required field: to", {
          correlationId,
          to,
        });
        return next(
          new CustomError(
            "Recipient email(s) are required",
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      // Normalize email fields to arrays for consistent processing
      const normalizedTo = Array.isArray(to) ? to : [to];
      const normalizedCc = Array.isArray(cc) ? cc : cc ? [cc] : [];

      // Validate email formats
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalidToEmails = normalizedTo.filter(
        (email) => !emailRegex.test(email)
      );
      const invalidCcEmails = normalizedCc.filter(
        (email) => !emailRegex.test(email)
      );

      if (invalidToEmails.length > 0) {
        logger.error("❌ Invalid recipient email format(s)", {
          correlationId,
          invalidEmails: invalidToEmails,
        });
        return next(
          new CustomError(
            `Invalid recipient email format(s): ${invalidToEmails.join(", ")}`,
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      if (invalidCcEmails.length > 0) {
        logger.error("❌ Invalid CC email format(s)", {
          correlationId,
          invalidEmails: invalidCcEmails,
        });
        return next(
          new CustomError(
            `Invalid CC email format(s): ${invalidCcEmails.join(", ")}`,
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      logger.info("📧 Email validation completed", {
        correlationId,
        jobId,
        userId,
        organizationId,
        recipientCount: normalizedTo.length,
        ccCount: normalizedCc.length,
        subject,
        messageLength: message?.length || 0,
        originalToType: Array.isArray(to) ? "array" : "string",
        originalCcType: Array.isArray(cc) ? "array" : "string",
      });

      // Fetch the OCR job to get project details and documents
      logger.info("🔍 Fetching OCR job", { correlationId, jobId });

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
      });

      if (!ocrJob) {
        logger.error("❌ OCR job not found or access denied", {
          correlationId,
          jobId,
          userId,
          organizationId,
        });
        return next(
          new CustomError(
            "OCR job not found or access denied",
            ErrorCodes.NOT_FOUND_ERROR,
            404
          )
        );
      }

      logger.info("✅ OCR job found", {
        correlationId,
        jobId,
        projectId: ocrJob.projectId,
        documentCount: Object.keys(ocrJob.documents || {}).length,
        jobStatus: ocrJob.status,
        documentsGenerationStatus: ocrJob.documents_generation_status,
      });

      // Verify project access
      logger.info("🔍 Verifying project access", {
        correlationId,
        projectId: ocrJob.projectId,
      });

      const project = await Project.findOne({
        projectId: ocrJob.projectId,
        $or: [{ createdBy: userId }, { organizationId }],
        isDeleted: false,
      });

      if (!project) {
        logger.error("❌ Project not found or access denied", {
          correlationId,
          projectId: ocrJob.projectId,
          userId,
          organizationId,
        });
        return next(
          new CustomError(
            "Project not found or access denied",
            ErrorCodes.NOT_FOUND_ERROR,
            404
          )
        );
      }

      logger.info("✅ Project access verified", {
        correlationId,
        projectId: project.projectId,
        projectName: project.name,
        projectType: project.typology,
      });

      // Check if documents are available and generation is complete
      if (!ocrJob.documents || Object.keys(ocrJob.documents).length === 0) {
        logger.error("❌ No documents available for OCR job", {
          correlationId,
          jobId,
          projectId: ocrJob.projectId,
          documents: ocrJob.documents,
        });
        return next(
          new CustomError(
            "No documents available for this job. Please ensure document generation is complete.",
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      if (ocrJob.documents_generation_status !== "completed") {
        logger.error("❌ Document generation not completed", {
          correlationId,
          jobId,
          projectId: ocrJob.projectId,
          documentsGenerationStatus: ocrJob.documents_generation_status,
        });
        return next(
          new CustomError(
            "Document generation is not yet complete. Please wait for the process to finish.",
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      const documentCount = Object.keys(ocrJob.documents).length;
      logger.info("📄 Documents validation completed", {
        correlationId,
        documentCount,
        documentTypes: Object.keys(ocrJob.documents),
        documentsGenerationStatus: ocrJob.documents_generation_status,
      });

      // Get all documents organized by category and credit
      const { documents, totalFileCount } = this.flattenDocumentStructure(
        ocrJob.documents
      );

      // Prepare email data for notification service
      const emailData = {
        type: "document_sharing",
        to: normalizedTo.map((email) => email),
        cc: normalizedCc.map((email) => email),
        subject:
          subject || `Your GREEN AI documents are ready - ${project.name}`,
        template: "document-sharing",
        data: {
          projectName: project.name,
          projectType: project.typology,
          projectDescription: project.description,
          message:
            message ||
            "Your GREEN AI documents have been successfully generated and are ready for review.",
          documents,
          jobId: ocrJob.jobId,
          projectId: project.projectId,
          organizationId: project.organizationId,
          organizationName: project.organizationName || project.organizationId, // Use actual name if available
          supportEmail: "support@leed-ai.com",
          platformName: "GREEN AI Platform",
          totalFiles: totalFileCount,
          jobStatus: ocrJob.status,
          documentsGenerationStatus: ocrJob.documents_generation_status,
          processingCompletedAt: ocrJob.updatedAt || ocrJob.createdAt,
          leedScore: ocrJob.result?.leedAnalysis?.overallScore || 0,
          completionPercentage:
            ocrJob.result?.leedAnalysis?.completionPercentage || 0,
        },
        priority: "high",
        category: "document_sharing",
        tags: ["documents", "project", "leed", "ocr"],
        metadata: {
          service: "project-service",
          jobId: ocrJob.jobId,
          projectId: project.projectId,
          correlationId,
          documentCount: documents.length, // Use array length since documents is now an array
          totalFileCount,
          requestTimestamp: new Date().toISOString(),
          processingTime: Date.now() - startTime,
          ocrJobStatus: ocrJob.status,
          documentsGenerationStatus: ocrJob.documents_generation_status,
        },
      };

      logger.info("📧 Email data prepared", {
        correlationId,
        template: emailData.template,
        recipientCount: emailData.to.length,
        ccCount: emailData.cc.length,
        subject: emailData.subject,
        documentCount: emailData.metadata.documentCount,
        totalFileCount: emailData.metadata.totalFileCount,
        priority: emailData.priority,
        category: emailData.category,
        type: emailData.type,
      });

      // Send email via notification service using event bus
      try {
        logger.info("🚀 Publishing email event to notification service", {
          correlationId,
          eventType: "notification.email.send.requested",
        });

        const eventBus = getEventBus();
        await eventBus.publish("notification.email.send.requested", emailData);

        const totalProcessingTime = Date.now() - startTime;
        logger.info("✅ Document email request published successfully", {
          correlationId,
          eventPublished: true,
          totalProcessingTime,
          emailData: {
            jobId: emailData.metadata.jobId,
            projectId: emailData.metadata.projectId,
            recipientCount: emailData.to.length,
            ccCount: emailData.cc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
            template: emailData.template,
            priority: emailData.priority,
            category: emailData.category,
            type: emailData.type,
          },
        });

        res.status(200).json({
          success: true,
          message: "Document email request sent successfully",
          data: {
            jobId: ocrJob.jobId,
            projectId: project.projectId,
            projectName: project.name,
            recipientCount: normalizedTo.length,
            ccCount: normalizedCc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
            correlationId,
            estimatedDeliveryTime: "2-5 minutes",
            processingTime: `${totalProcessingTime}ms`,
            documentsGenerationStatus: ocrJob.documents_generation_status,
            leedScore: ocrJob.result?.leedAnalysis?.overallScore || 0,
            completionPercentage:
              ocrJob.result?.leedAnalysis?.completionPercentage || 0,
          },
        });
      } catch (eventError) {
        const totalProcessingTime = Date.now() - startTime;
        logger.error("❌ Failed to publish document email event", {
          correlationId,
          error: eventError.message,
          stack: eventError.stack,
          totalProcessingTime,
          emailData: {
            jobId: emailData.metadata.jobId,
            projectId: emailData.metadata.projectId,
            recipientCount: emailData.to.length,
            ccCount: emailData.cc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
          },
        });

        return next(
          new CustomError(
            "Failed to send document email request. Please try again later.",
            ErrorCodes.INTERNAL_SERVER_ERROR,
            500
          )
        );
      }
    } catch (error) {
      logger.error("❌ Document email request failed with unexpected error", {
        error: error.message,
        stack: error.stack,
        requestBody: req.body,
        userId: req.user?.userId,
        organizationId: req.user?.organizationId,
        timestamp: new Date().toISOString(),
      });
      next(error);
    }
  }

  flattenDocumentStructure(documents) {
    if (!documents || typeof documents !== "object") {
      return { documents: [], totalFileCount: 0, categories: [] };
    }

    const flattenedDocs = [];
    const categories = new Set();
    let totalFileCount = 0;

    try {
      for (const [categoryCode, categoryData] of Object.entries(documents)) {
        if (categoryData && typeof categoryData === "object") {
          categories.add(categoryCode);

          for (const [creditCode, creditData] of Object.entries(categoryData)) {
            if (creditData && typeof creditData === "object") {
              for (const [docType, docArray] of Object.entries(creditData)) {
                if (Array.isArray(docArray) && docArray.length > 0) {
                  docArray.forEach((doc) => {
                    totalFileCount++;
                    flattenedDocs.push(doc.sas_url || "");
                  });
                }
              }
            }
          }
        }
      }

      return {
        documents: flattenedDocs,
        totalFileCount,
        categories: Array.from(categories),
        categoryCount: categories.size,
      };
    } catch (error) {
      logger.error("Error flattening document structure:", error);
      return { documents: [], totalFileCount: 0, categories: [] };
    }
  }

  async getScorecardByProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { userId, organizationId } = req.user;

      logger.info("Validating project access", {
        projectId,
        userId,
        organizationId,
      });

      const project = await Project.findOne({
        projectId,
        $or: [{ userId }, { organizationId }],
      });

      if (!project) {
        logger.error("Project not found or access denied", {
          projectId,
          userId,
          organizationId,
        });
        throw new CustomError(
          "Project not found or access den ied",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      logger.info("Project access validated successfully", { projectId });

      logger.info("Retrieving scorecards for project", { projectId });

      const scorecards = await Scorecard.getSummaryByProject(projectId);

      const final = {
        projectId,
        scorecards,
      };
      logger.info("Scorecards retrieved successfully", final);

      res.status(200).json(final);
    } catch (error) {
      logger.error("Error retrieving scorecards for project:", error, {
        projectId: req.params.projectId,
        errorMessage: error.message,
      });
      next(error);
    }
  }

  /**
   * Get detailed scorecard status including prerequisites and certification level
   */
  async getScorecardStatus(req, res, next) {
    try {
      const { projectId } = req.params;
      const { userId, organizationId } = req.user;

      logger.info("Getting detailed scorecard status", {
        projectId,
        userId,
        organizationId,
      });

      // Validate project access
      const project = await Project.findOne({
        projectId,
        $or: [{ userId }, { organizationId }],
      });

      if (!project) {
        throw new CustomError(
          "Project not found or access denied",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      // Get overall status including prerequisites
      const overallStatus = await Scorecard.getOverallStatus(projectId);

      if (!overallStatus) {
        return res.status(200).json({
          projectId,
          status: "no_analysis",
          message: "No scorecard data available for this project",
          summary: null,
          prerequisites: null,
          certificationLevel: "Not Certified",
        });
      }

      logger.info("Detailed scorecard status retrieved", {
        projectId,
        certificationLevel: overallStatus.certificationLevel,
        totalPoints: overallStatus.summary.overall.achieved,
        prerequisitesPassed: overallStatus.prerequisites.passed,
        prerequisitesTotal: overallStatus.prerequisites.total,
      });

      res.status(200).json({
        projectId,
        status: "available",
        ...overallStatus,
        analysisProgress: {
          completionPercentage:
            overallStatus.summary.overall.targeted > 0
              ? Math.round(
                (overallStatus.summary.overall.achieved /
                  overallStatus.summary.overall.targeted) *
                100
              )
              : 0,
          creditsAnalyzed: Object.values(
            overallStatus.summary.scorecard
          ).reduce(
            (total, category) => total + Object.keys(category.credits).length,
            0
          ),
          categoriesAnalyzed: Object.keys(overallStatus.summary.scorecard)
            .length,
        },
      });
    } catch (error) {
      logger.error("Error getting detailed scorecard status:", error, {
        projectId: req.params.projectId,
        errorMessage: error.message,
      });
      next(error);
    }
  }

  async createSubmission(req, res, next) {
    try {
      const { projectId, jobId, name } = req.body;
      const { userId, organizationId } = req.user;

      logger.info("Creating submission", {
        projectId,
        jobId,
        userId,
        organizationId,
      });

      if (!projectId || !jobId) {
        throw new CustomError(
          "Missing required fields: projectId and jobId are required",
          400,
          ErrorCodes.VALIDATION_ERROR
        );
      }

      const project = await this.verifyProjectAccess(
        projectId,
        userId,
        organizationId,
        req.user.role
      );

      const ocrJob = await OcrJob.findOne({ jobId, projectId });
      console.log(ocrJob, "ocrJob");
      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found for the specified project",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      const submissionData = await Submission.create({
        projectId,
        jobId,
        name,
      });

      logger.info("Submission created successfully", {
        submissionId: submissionData._id,
        projectId,
        jobId,
      });

      res.status(201).json({
        success: true,
        message: "Submission created successfully",
        data: submissionData,
      });
    } catch (error) {
      logger.error("Error creating submission for project:", error);
      next(error);
    }
  }

  async getSubmissionsByProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { userId, organizationId } = req.user;

      logger.info("Getting submissions for project", {
        projectId,
        userId,
        organizationId,
      });

      await this.verifyProjectAccess(
        projectId,
        userId,
        organizationId,
        req.user.role
      );

      const submissions = await Submission.findByProject(projectId);

      if (!submissions || submissions.length === 0) {
        return res.status(200).json({
          success: true,
          message: "No submissions found for this project",
          data: [],
        });
      }

      const submissionsWithJobData = await Promise.all(
        submissions.map(async (submission) => {
          try {
            const ocrJob = await OcrJob.findOne({
              jobId: submission.jobId,
              projectId: submission.projectId,
            });

            if (ocrJob) {
              return {
                submissionId: submission._id,
                projectId: submission.projectId,
                jobId: submission.jobId,
                createdAt: submission.createdAt,
                updatedAt: submission.updatedAt,
                ocrJob: {
                  status: ocrJob.status,
                  documents_generation_status:
                    ocrJob.documents_generation_status,
                  progress: ocrJob.progress,
                  result: ocrJob.result
                    ? this.filterResultData(ocrJob.result)
                    : null,
                  documents: ocrJob.documents,
                  createdAt: ocrJob.createdAt,
                  completedAt: ocrJob.completedAt,
                  files: ocrJob.files,
                  categories: ocrJob.categories,
                  credits: ocrJob.credits,
                },
              };
            } else {
              return {
                submissionId: submission._id,
                projectId: submission.projectId,
                jobId: submission.jobId,
                createdAt: submission.createdAt,
                updatedAt: submission.updatedAt,
                ocrJob: null,
                error: "OCR job data not found",
              };
            }
          } catch (error) {
            logger.warn("Failed to fetch OCR job data for submission", {
              submissionId: submission._id,
              jobId: submission.jobId,
              error: error.message,
            });
            return {
              submissionId: submission._id,
              projectId: submission.projectId,
              jobId: submission.jobId,
              createdAt: submission.createdAt,
              updatedAt: submission.updatedAt,
              ocrJob: null,
              error: "Failed to fetch OCR job data",
            };
          }
        })
      );

      logger.info("Submissions retrieved successfully", {
        projectId,
        submissionCount: submissionsWithJobData.length,
      });

      res.status(200).json({
        success: true,
        message: "Submissions retrieved successfully",
        data: submissionsWithJobData,
      });
    } catch (error) {
      logger.error("Error retrieving submissions for project:", error);
      next(error);
    }
  }

  async getSubmissionById(req, res, next) {
    try {
      const { submissionId } = req.params;
      const { userId, organizationId } = req.user;

      logger.info("Getting submission by ID", {
        submissionId,
        userId,
        organizationId,
      });

      const submission = await Submission.findById(submissionId);

      if (!submission) {
        throw new CustomError(
          "Submission not found",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      await this.verifyProjectAccess(
        submission.projectId,
        userId,
        organizationId,
        req.user.role
      );

      const ocrJob = await OcrJob.findOne({
        jobId: submission.jobId,
        projectId: submission.projectId,
      });

      if (!ocrJob) {
        throw new CustomError(
          "OCR job not found for this submission",
          404,
          ErrorCodes.RESOURCE_NOT_FOUND
        );
      }

      const submissionWithJobData = {
        submissionId: submission._id,
        projectId: submission.projectId,
        jobId: submission.jobId,
        createdAt: submission.createdAt,
        updatedAt: submission.updatedAt,
        ocrJob: {
          status: ocrJob.status,
          documents_generation_status: ocrJob.documents_generation_status,
          progress: ocrJob.progress,
          result: ocrJob.result ? this.filterResultData(ocrJob.result) : null,
          documents: ocrJob.documents,
          createdAt: ocrJob.createdAt,
          completedAt: ocrJob.completedAt,
          files: ocrJob.files,
          categories: ocrJob.categories,
          credits: ocrJob.credits,
        },
      };

      logger.info("Submission retrieved successfully", { submissionId });

      res.status(200).json({
        success: true,
        message: "Submission retrieved successfully",
        data: submissionWithJobData,
      });
    } catch (error) {
      logger.error("Error retrieving submission by ID:", error);
      next(error);
    }
  }
}

module.exports = new OcrController();
