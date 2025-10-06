const Logger = require("@leed-ai/logger");
const { CustomError } = require("@leed-ai/errors");

const logger = new Logger("document-service-storage-factory");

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
          this.storageInstance = require("./azureBlobStorageService");
          logger.info("Azure Blob Storage initialized");
          break;
        case "local":
          this.storageInstance = require("./fileStorageService");
          logger.info("Local File Storage initialized");
          break;
        default:
          throw new CustomError(
            `Unsupported storage type: ${this.storageType}`,
            500
          );
      }
    } catch (error) {
      logger.error("Failed to initialize storage:", error);
      throw new CustomError(
        `Storage initialization failed: ${error.message}`,
        500
      );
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

      if (this.storageType === "azure") {
        if (!options.projectId) {
          throw new CustomError(
            "Project ID is required for Azure storage",
            400
          );
        }
        return await storage.storeFile(file, options);
      } else {
        return await storage.storeFile(file, options);
      }
    } catch (error) {
      logger.error("Storage operation failed:", error);
      throw error;
    }
  }

  async deleteFile(filePath, projectId = null) {
    try {
      const storage = this.getStorageInstance();

      if (this.storageType === "azure") {
        if (!projectId) {
          throw new CustomError(
            "Project ID is required for Azure storage deletion",
            400
          );
        }
        return await storage.deleteFile(projectId, filePath);
      } else {
        return await storage.deleteFile(filePath);
      }
    } catch (error) {
      logger.error("Delete operation failed:", error);
      throw error;
    }
  }

  async retrieveFile(filePath, projectId = null) {
    try {
      const storage = this.getStorageInstance();

      if (this.storageType === "azure") {
        if (!projectId) {
          throw new CustomError(
            "Project ID is required for Azure storage retrieval",
            400
          );
        }
        return await storage.retrieveFile(projectId, filePath);
      } else {
        const fs = require("fs").promises;
        const path = require("path");

        const fullPath = path.isAbsolute(filePath)
          ? filePath
          : path.join(storage.baseUploadPath, filePath);

        const buffer = await fs.readFile(fullPath);
        const stats = await fs.stat(fullPath);

        return {
          buffer,
          properties: {
            contentLength: stats.size,
            lastModified: stats.mtime,
            contentType: "application/octet-stream",
          },
        };
      }
    } catch (error) {
      logger.error("Retrieve operation failed:", error);
      throw error;
    }
  }

  async archiveProject(projectId) {
    try {
      if (this.storageType !== "azure") {
        throw new CustomError(
          "Project archival is only supported with Azure storage",
          400
        );
      }

      const storage = this.getStorageInstance();
      return await storage.moveProjectToColdStorage(projectId);
    } catch (error) {
      logger.error("Archive operation failed:", error);
      throw error;
    }
  }

  async createProjectContainer(projectId) {
    try {
      if (this.storageType !== "azure") {
        logger.info("Project container creation not needed for local storage");
        return {
          created: false,
          note: "Local storage does not require containers",
        };
      }

      const storage = this.getStorageInstance();
      return await storage.createProjectContainer(projectId);
    } catch (error) {
      logger.error("Container creation failed:", error);
      throw error;
    }
  }

  async getStorageStats(projectId = null) {
    try {
      const storage = this.getStorageInstance();

      if (this.storageType === "azure" && projectId) {
        return await storage.getProjectStorageStats(projectId);
      } else if (this.storageType === "local") {
        return await storage.getStorageStats();
      } else {
        throw new CustomError(
          "Storage stats require projectId for Azure storage",
          400
        );
      }
    } catch (error) {
      logger.error("Storage stats operation failed:", error);
      throw error;
    }
  }

  getStorageInfo() {
    return {
      storageType: this.storageType,
      isAzureStorage: this.storageType === "azure",
      isLocalStorage: this.storageType === "local",
      supportsArchival: this.storageType === "azure",
      supportsContainers: this.storageType === "azure",
      configuration: {
        storageType: this.storageType,
        azureConfigured: !!(
          process.env.AZURE_STORAGE_ACCOUNT_NAME &&
          process.env.AZURE_STORAGE_ACCOUNT_KEY
        ),
        localPath:
          this.storageType === "local"
            ? process.env.STORAGE_PATH || "default"
            : null,
      },
    };
  }

  validateConfiguration() {
    const errors = [];

    if (this.storageType === "azure") {
      if (!process.env.AZURE_STORAGE_ACCOUNT_NAME) {
        errors.push(
          "AZURE_STORAGE_ACCOUNT_NAME environment variable is required"
        );
      }
      if (!process.env.AZURE_STORAGE_ACCOUNT_KEY) {
        errors.push(
          "AZURE_STORAGE_ACCOUNT_KEY environment variable is required"
        );
      }
    }

    if (errors.length > 0) {
      throw new CustomError(
        `Storage configuration errors: ${errors.join(", ")}`,
        500
      );
    }

    return true;
  }

  async healthCheck() {
    try {
      const storage = this.getStorageInstance();
      const info = this.getStorageInfo();

      this.validateConfiguration();

      if (this.storageType === "azure") {
        const { BlobServiceClient } = require("@azure/storage-blob");
        const client = new BlobServiceClient(
          `https://${process.env.AZURE_STORAGE_ACCOUNT_NAME}.blob.core.windows.net`,
          storage.sharedKeyCredential
        );

        await client.getProperties();
      }

      return {
        status: "healthy",
        storageType: this.storageType,
        timestamp: new Date(),
        configuration: info.configuration,
      };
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
}

module.exports = new StorageFactory();
