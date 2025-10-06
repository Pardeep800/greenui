const Logger = require("@leed-ai/logger");
const { getEventBus, OCR_EVENTS } = require("@leed-ai/event-bus");
const { getSocketService } = require("../services/socketService");

const logger = new Logger("ocr-event-handler");

class OcrEventHandler {
  constructor() {
    this.eventBus = null;
    this.socketService = null;
    this.isInitialized = false;
    this.subscriptionIds = [];
  }

  async initialize() {
    try {
      logger.info("🔄 Initializing OCR Event Handler...");

      this.eventBus = getEventBus();
      await this.eventBus.connect();

      this.socketService = getSocketService();

      await this.setupEventSubscriptions();

      this.isInitialized = true;
      logger.info("✅ OCR Event Handler initialized successfully");
    } catch (error) {
      logger.error("❌ Failed to initialize OCR Event Handler:", error);
      throw error;
    }
  }

  async setupEventSubscriptions() {
    try {
      const subscriptions = [
        {
          event: OCR_EVENTS.OCR_EXTRACT_STARTED,
          handler: this.handleOcrStarted.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_PROGRESS_UPDATE,
          handler: this.handleOcrProgressUpdate.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_JOB_COMPLETED,
          handler: this.handleOcrCompleted.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_JOB_FAILED,
          handler: this.handleOcrFailed.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_JOB_CANCELLED,
          handler: this.handleOcrCancelled.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_FILE_PROCESSING_STARTED,
          handler: this.handleFileProcessingStarted.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_FILE_PROCESSING_COMPLETED,
          handler: this.handleFileProcessingCompleted.bind(this),
        },
        {
          event: OCR_EVENTS.OCR_FILE_PROCESSING_FAILED,
          handler: this.handleFileProcessingFailed.bind(this),
        },
      ];

      for (const { event, handler } of subscriptions) {
        const subscriptionId = await this.eventBus.subscribe(event, handler);
        this.subscriptionIds.push({ event, subscriptionId });
        logger.info(`📻 Subscribed to ${event}`, { subscriptionId });
      }

      logger.info("✅ All OCR event subscriptions setup completed");
    } catch (error) {
      logger.error("❌ Failed to setup OCR event subscriptions:", error);
      throw error;
    }
  }

  async handleOcrStarted(eventData) {
    try {
      logger.info("🚀 OCR job started", {
        jobId: eventData.data?.jobId,
        projectId: eventData.data?.projectId,
      });

      const updateData = this.formatOcrUpdate(eventData, "started", {
        status: "processing",
        message: "OCR extraction has started",
        progress: {
          percentage: 0,
          stage: "initializing",
          currentFile: null,
          totalFiles: eventData.data?.files
            ? Object.keys(eventData.data.files).length
            : 0,
          processedFiles: 0,
        },
      });

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle OCR started event:", error);
    }
  }

  async handleOcrProgressUpdate(eventData) {
    try {
      logger.info("📊 OCR progress update", {
        jobId: eventData.data?.jobId,
        progress: eventData.data?.progress,
      });

      const updateData = this.formatOcrUpdate(eventData, "progress", {
        status: "processing",
        message: "OCR extraction in progress",
        progress: eventData.data?.progress || {},
      });

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle OCR progress update:", error);
    }
  }

  async handleOcrCompleted(eventData) {
    try {
      logger.info("✅ OCR job completed", {
        jobId: eventData.data?.jobId,
        projectId: eventData.data?.projectId,
      });

      const updateData = this.formatOcrUpdate(eventData, "completed", {
        status: "completed",
        message: "OCR extraction completed successfully",
        progress: {
          percentage: 100,
          stage: "completed",
          currentFile: null,
          totalFiles: eventData.data?.totalFiles || 0,
          processedFiles: eventData.data?.processedFiles || 0,
        },
        result: eventData.data?.result || {},
      });

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle OCR completed event:", error);
    }
  }

  async handleOcrFailed(eventData) {
    try {
      logger.info("❌ OCR job failed", {
        jobId: eventData.data?.jobId,
        error: eventData.data?.error,
      });

      const updateData = this.formatOcrUpdate(eventData, "failed", {
        status: "failed",
        message: "OCR extraction failed",
        error: eventData.data?.error || "Unknown error occurred",
        progress: eventData.data?.progress || {},
      });

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle OCR failed event:", error);
    }
  }

  async handleOcrCancelled(eventData) {
    try {
      logger.info("🚫 OCR job cancelled", {
        jobId: eventData.data?.jobId,
        reason: eventData.data?.reason,
      });

      const updateData = this.formatOcrUpdate(eventData, "cancelled", {
        status: "cancelled",
        message: "OCR extraction was cancelled",
        reason: eventData.data?.reason || "User cancelled",
        progress: eventData.data?.progress || {},
      });

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle OCR cancelled event:", error);
    }
  }

  async handleFileProcessingStarted(eventData) {
    try {
      logger.info("📄 File processing started", {
        jobId: eventData.data?.jobId,
        fileName: eventData.data?.fileName,
      });

      const updateData = this.formatOcrUpdate(
        eventData,
        "file_processing_started",
        {
          status: "processing",
          message: `Processing file: ${eventData.data?.fileName || "Unknown file"}`,
          currentFile: eventData.data?.fileName,
          progress: eventData.data?.progress || {},
        }
      );

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle file processing started event:", error);
    }
  }

  async handleFileProcessingCompleted(eventData) {
    try {
      logger.info("✅ File processing completed", {
        jobId: eventData.data?.jobId,
        fileName: eventData.data?.fileName,
      });

      const updateData = this.formatOcrUpdate(
        eventData,
        "file_processing_completed",
        {
          status: "processing",
          message: `Completed processing: ${eventData.data?.fileName || "Unknown file"}`,
          completedFile: eventData.data?.fileName,
          progress: eventData.data?.progress || {},
        }
      );

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error(
        "❌ Failed to handle file processing completed event:",
        error
      );
    }
  }

  async handleFileProcessingFailed(eventData) {
    try {
      logger.info("❌ File processing failed", {
        jobId: eventData.data?.jobId,
        fileName: eventData.data?.fileName,
        error: eventData.data?.error,
      });

      const updateData = this.formatOcrUpdate(
        eventData,
        "file_processing_failed",
        {
          status: "processing",
          message: `Failed to process: ${eventData.data?.fileName || "Unknown file"}`,
          failedFile: eventData.data?.fileName,
          error: eventData.data?.error,
          progress: eventData.data?.progress || {},
        }
      );

      this.socketService.broadcastOcrUpdate(updateData);
    } catch (error) {
      logger.error("❌ Failed to handle file processing failed event:", error);
    }
  }

  formatOcrUpdate(eventData, eventType, additionalData = {}) {
    return {
      jobId: eventData.data?.jobId,
      projectId: eventData.data?.projectId,
      userId: eventData.data?.userId,
      organizationId: eventData.data?.organizationId,
      data: {
        eventType,
        timestamp: new Date().toISOString(),
        correlationId: eventData.correlationId,
        source: eventData.source,
        ...additionalData,
      },
    };
  }

  async shutdown() {
    try {
      logger.info("🔄 Shutting down OCR Event Handler...");

      for (const { event, subscriptionId } of this.subscriptionIds) {
        try {
          await this.eventBus.unsubscribe(event, subscriptionId);
          logger.info(`📻 Unsubscribed from ${event}`);
        } catch (error) {
          logger.warn(`⚠️ Failed to unsubscribe from ${event}:`, error);
        }
      }

      this.subscriptionIds = [];
      this.isInitialized = false;

      logger.info("✅ OCR Event Handler shutdown completed");
    } catch (error) {
      logger.error("❌ Failed to shutdown OCR Event Handler:", error);
      throw error;
    }
  }

  getStats() {
    return {
      isInitialized: this.isInitialized,
      subscriptions: this.subscriptionIds.length,
      subscribedEvents: this.subscriptionIds.map((sub) => sub.event),
    };
  }
}

let ocrEventHandlerInstance = null;

const getOcrEventHandler = () => {
  if (!ocrEventHandlerInstance) {
    ocrEventHandlerInstance = new OcrEventHandler();
  }
  return ocrEventHandlerInstance;
};

module.exports = {
  OcrEventHandler,
  getOcrEventHandler,
};
