const Logger = require("@leed-ai/logger");
const azureBlobService = require("./azureBlobService");
const { getEventBus, DOCUMENT_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("storage-sync-service");

class StorageSyncService {
  constructor() {
    this.eventBus = null;
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      logger.info("Storage Sync Service initialized");
    } catch (error) {
      logger.error("Failed to initialize Storage Sync Service:", error);
      throw error;
    }
  }

  async syncProjectStorage(projectId, organizationId) {
    try {
      logger.info("Syncing project storage", { projectId, organizationId });

      const containerName =
        process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
      const basePath = `${organizationId}/${projectId}`;

      const storageDetails = await azureBlobService.getProjectStorageDetails({
        containerName,
        basePath,
        organizationId,
        projectId,
        filters: { isDeleted: false },
      });

      if (!storageDetails) {
        logger.warn("No storage details found", { projectId, organizationId });
        return null;
      }

      // Prepare storage data for project model
      const storageData = {
        usedStorage: storageDetails.totalSize,
        files: storageDetails.files.map((file) => ({
          fileName: file.fileName,
          fileSize: file.fileSize,
          mimeType: file.mimeType,
          uploadedAt: new Date(file.lastModified),
          uploadedBy: file.uploadedBy,
          blobPath: file.filePath,
          documentId: file.filePath, // Use file path as document ID if not available
          folderType: file.folderType,
        })),
      };

      // Publish storage updated event
      await this.publishStorageUpdate({
        projectId,
        organizationId,
        operation: "sync",
        storageData,
        totalUsedStorage: storageDetails.totalSize,
        totalFiles: storageDetails.totalFiles,
      });

      logger.info("Project storage synced successfully", {
        projectId,
        totalFiles: storageDetails.totalFiles,
        totalSize: storageDetails.totalSize,
      });

      return storageData;
    } catch (error) {
      logger.error("Failed to sync project storage:", error);
      throw error;
    }
  }

  async handleFileUpload(uploadData) {
    try {
      const { projectId, organizationId, fileData } = uploadData;

      logger.info("Handling file upload for storage sync", {
        projectId,
        fileName: fileData.fileName,
        fileSize: fileData.fileSize,
      });

      // Publish storage updated event
      await this.publishStorageUpdate({
        projectId,
        organizationId,
        operation: "add",
        fileData: {
          fileName: fileData.fileName,
          fileSize: fileData.fileSize,
          mimeType: fileData.mimeType,
          uploadedAt: fileData.uploadedAt || new Date(),
          uploadedBy: fileData.uploadedBy,
          blobPath: fileData.blobPath,
          documentId: fileData.documentId,
          folderType: fileData.folderType,
        },
        correlationId: uploadData.correlationId,
      });

      logger.info("File upload storage sync completed", {
        projectId,
        fileName: fileData.fileName,
      });
    } catch (error) {
      logger.error("Failed to handle file upload storage sync:", error);
      throw error;
    }
  }

  async handleFileDelete(deleteData) {
    try {
      const { projectId, organizationId, documentId, fileSize } = deleteData;

      logger.info("Handling file deletion for storage sync", {
        projectId,
        documentId,
        fileSize,
      });

      // Publish storage updated event
      await this.publishStorageUpdate({
        projectId,
        organizationId,
        operation: "remove",
        fileData: {
          documentId,
          fileSize,
        },
        correlationId: deleteData.correlationId,
      });

      logger.info("File deletion storage sync completed", {
        projectId,
        documentId,
      });
    } catch (error) {
      logger.error("Failed to handle file deletion storage sync:", error);
      throw error;
    }
  }

  async publishStorageUpdate(data) {
    try {
      if (!this.eventBus) {
        this.eventBus = getEventBus();
      }

      const eventData = {
        projectId: data.projectId,
        organizationId: data.organizationId,
        operation: data.operation,
        fileData: data.fileData,
        storageData: data.storageData,
        totalUsedStorage: data.totalUsedStorage,
        totalFiles: data.totalFiles,
        updatedAt: new Date().toISOString(),
        correlationId: data.correlationId || `storage-${Date.now()}`,
      };

      await this.eventBus.publish(DOCUMENT_EVENTS.STORAGE_UPDATED, eventData);

      logger.info("Storage update event published", {
        projectId: data.projectId,
        operation: data.operation,
      });
    } catch (error) {
      logger.error("Failed to publish storage update event:", error);
      throw error;
    }
  }
}

module.exports = new StorageSyncService();
