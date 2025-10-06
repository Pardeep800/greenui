const { getEventBus, DOCUMENT_EVENTS } = require("@leed-ai/event-bus");
const Logger = require("@leed-ai/logger");
const storageSyncService = require("../services/storageSyncService");

const logger = new Logger("storage-event-listener");

class StorageEventListener {
  constructor() {
    this.eventBus = null;
    this.initialized = false;
  }

  async initialize() {
    try {
      if (this.initialized) {
        return;
      }

      this.eventBus = getEventBus();
      await this.eventBus.connect();

      // Subscribe to document events for automatic storage sync
      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_UPLOADED,
        this.handleDocumentUploaded.bind(this)
      );

      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_DELETED,
        this.handleDocumentDeleted.bind(this)
      );

      // Also subscribe to document.updated for override cases
      await this.eventBus.subscribe(
        "document.updated",
        this.handleDocumentUpdated.bind(this)
      );

      this.initialized = true;
      logger.info("Storage event listener initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize storage event listener:", error);
      throw error;
    }
  }

  async handleDocumentUploaded(eventData) {
    try {
      logger.info("Handling document uploaded event for storage sync", {
        projectId: eventData.projectId,
        documentId: eventData.documentId,
        fileName: eventData.fileName,
      });

      // Trigger automatic storage sync
      await this.syncProjectStorage(
        eventData.projectId,
        eventData.organizationId
      );
    } catch (error) {
      logger.error("Error handling document uploaded event:", error);
    }
  }

  async handleDocumentDeleted(eventData) {
    try {
      logger.info("Handling document deleted event for storage sync", {
        projectId: eventData.projectId,
        documentId: eventData.documentId,
        isUploadFolder: eventData.isUploadFolder,
      });

      // Skip storage sync for soft deleted upload folder documents
      if (eventData.isUploadFolder) {
        logger.info(
          "Skipping storage sync for soft deleted upload folder document",
          {
            projectId: eventData.projectId,
            documentId: eventData.documentId,
          }
        );
        return;
      }

      // Trigger automatic storage sync only for hard deleted documents
      await this.syncProjectStorage(
        eventData.projectId,
        eventData.organizationId
      );
    } catch (error) {
      logger.error("Error handling document deleted event:", error);
    }
  }

  async handleDocumentUpdated(eventData) {
    try {
      logger.info("Handling document updated event for storage sync", {
        projectId: eventData.projectId,
        documentId: eventData.documentId,
        filename: eventData.filename,
        isOverride: eventData.isOverride,
      });

      // Trigger automatic storage sync
      await this.syncProjectStorage(
        eventData.projectId,
        eventData.organizationId
      );
    } catch (error) {
      logger.error("Error handling document updated event:", error);
    }
  }

  async syncProjectStorage(projectId, organizationId) {
    try {
      logger.info("Auto-syncing storage for project", {
        projectId,
        organizationId,
      });

      const syncResult = await storageSyncService.syncProjectStorage(
        projectId,
        organizationId
      );

      if (syncResult) {
        logger.info("Storage auto-sync completed successfully", {
          projectId,
          totalFiles: syncResult.totalFiles,
          usedStorage: syncResult.usedStorage,
        });
      }
    } catch (error) {
      logger.error("Failed to auto-sync storage:", error);
    }
  }

  async disconnect() {
    try {
      if (this.eventBus) {
        await this.eventBus.disconnect();
        this.initialized = false;
        logger.info("Storage event listener disconnected");
      }
    } catch (error) {
      logger.error("Error disconnecting storage event listener:", error);
    }
  }
}

module.exports = StorageEventListener;
