/**
 * Storage Factory for Config Service
 * Manages different storage types (Azure, local, etc.)
 * Follows the same pattern as document-service
 */

const Logger = require("@leed-ai/logger");
const { CustomError } = require("@leed-ai/errors");
const AzureStorageService = require("./azureStorageService");

const logger = new Logger("config-service-storage-factory");

class StorageFactory {
  constructor() {
    this.storageType = process.env.STORAGE_TYPE || "azure";
    this.storageInstance = null;
    this.initializeStorage();
  }

  initializeStorage() {
    try {
      switch (this.storageType.toLowerCase()) {
        case "azure":
          this.storageInstance = new AzureStorageService();
          logger.info("Azure storage initialized for config service");
          break;
        case "local":
          // TODO: Implement local storage service if needed
          throw new CustomError("Local storage not implemented for config service", 500);
        default:
          throw new CustomError(`Unsupported storage type: ${this.storageType}`, 500);
      }
    } catch (error) {
      logger.error("Failed to initialize storage:", error);
      throw error;
    }
  }

  getStorageInstance() {
    if (!this.storageInstance) {
      throw new CustomError("Storage not initialized", 500);
    }
    return this.storageInstance;
  }

  async storeFile(file, options = {}) {
    try {
      const storage = this.getStorageInstance();
      return await storage.storeFile(file, options);
    } catch (error) {
      logger.error("Storage operation failed:", error);
      throw error;
    }
  }

  async deleteFile(filePath, options = {}) {
    try {
      const storage = this.getStorageInstance();
      return await storage.deleteFile(filePath, options);
    } catch (error) {
      logger.error("File deletion failed:", error);
      throw error;
    }
  }

  async getFileInfo(filePath, options = {}) {
    try {
      const storage = this.getStorageInstance();
      return await storage.getFileInfo(filePath, options);
    } catch (error) {
      logger.error("File info retrieval failed:", error);
      throw error;
    }
  }

  async healthCheck() {
    try {
      const storage = this.getStorageInstance();
      return await storage.healthCheck();
    } catch (error) {
      logger.error("Storage health check failed:", error);
      return {
        status: "unhealthy",
        storageType: this.storageType,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }

  getStorageInfo() {
    return {
      storageType: this.storageType,
      configuration: {
        maxFileSize: process.env.MAX_FILE_SIZE || "50MB",
        allowedTypes: process.env.ALLOWED_FILE_TYPES || "pdf,doc,docx,xlsx,jpg,jpeg,png,txt,csv,ppt,pptx,xls,xlsm,xlsb",
        containerName: process.env.CONFIG_SERVICE_CONTAINER || "prompts",
        accountName: process.env.AZURE_STORAGE_ACCOUNT_NAME || "greenai2502079712",
      },
    };
  }

  validateConfiguration() {
    const errors = [];

    if (this.storageType === "azure") {
      if (!process.env.AZURE_STORAGE_ACCOUNT_KEY) {
        errors.push("AZURE_STORAGE_ACCOUNT_KEY not configured");
      }
      // Note: AZURE_STORAGE_ACCOUNT_NAME is optional, defaults to greenai2502079712
    }

    if (errors.length > 0) {
      throw new CustomError(
        `Storage configuration errors: ${errors.join(", ")}`,
        500
      );
    }

    return true;
  }
}

module.exports = new StorageFactory();
