/**
 * Azure Storage Service for Config Service
 * Handles file storage for credit samples
 * Follows the same pattern as document-service
 */

const {
  BlobServiceClient,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");
const path = require("path");
const crypto = require("crypto");
const Logger = require("@leed-ai/logger");
const { generateUUID } = require("@leed-ai/utils");
const { CustomError } = require("@leed-ai/errors");

const logger = new Logger("config-service-azure-storage");

class AzureStorageService {
  constructor() {
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME || "greenai2502079712";
    this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    this.containerName = process.env.CONFIG_SERVICE_CONTAINER || "prompts";

    if (!this.accountKey) {
      throw new CustomError("Azure storage account key not configured", 500);
    }

    this.sharedKeyCredential = new StorageSharedKeyCredential(
      this.accountName,
      this.accountKey
    );
    this.blobServiceClient = new BlobServiceClient(
      `https://${this.accountName}.blob.core.windows.net`,
      this.sharedKeyCredential
    );

    this.maxFileSize = (parseInt(process.env.MAX_FILE_SIZE) || 50) * 1024 * 1024;
    this.allowedTypes = (
      process.env.ALLOWED_FILE_TYPES || "pdf,doc,docx,xlsx,jpg,jpeg,png,txt,csv"
    ).split(",");

    this.initializeContainer();
  }

  async initializeContainer() {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      await containerClient.createIfNotExists({
        access: "blob",
        metadata: {
          service: "config-service",
          createdAt: new Date().toISOString(),
        },
      });
      logger.info(`Container initialized: ${this.containerName}`);
    } catch (error) {
      logger.error("Failed to initialize container:", error);
      throw error;
    }
  }

  sanitizeMetadataValue(value) {
    if (typeof value !== "string") {
      value = String(value);
    }
    return value.replace(/[^\x00-\x7F]/g, "").substring(0, 128);
  }

  validateFile(file) {
    if (!file) {
      throw new CustomError("No file provided", 400);
    }

    if (file.size > this.maxFileSize) {
      throw new CustomError(
        `File size exceeds maximum allowed size of ${Math.round(this.maxFileSize / 1024 / 1024)}MB`,
        400
      );
    }

    const fileExtension = path.extname(file.originalname).toLowerCase().substring(1);
    if (!this.allowedTypes.includes(fileExtension)) {
      throw new CustomError(
        `File type "${fileExtension}" not allowed. Allowed types: ${this.allowedTypes.join(", ")}`,
        400
      );
    }
  }

  generateFilePath(organizationId, categoryId, creditId, fileName) {
    // Build blob path relative to the container. Do NOT prefix with container name
    // Container is already `prompts`, so final URL becomes: /prompts/<category>/<credit>/Samples/<file>
    const categoryCode = categoryId || "IEQ";
    const creditCode = creditId || "IEQCR3";

    return `${categoryCode}/${creditCode}/Samples/${fileName}`;
  }

  async storeFile(file, options = {}) {
    try {
      const {
        organizationId,
        categoryId,
        creditId,
        preserveOriginalName = true,
      } = options;

      if (!organizationId || !categoryId || !creditId) {
        throw new CustomError("Organization ID, Category ID, and Credit ID are required", 400);
      }

      this.validateFile(file);

      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      await containerClient.createIfNotExists();

      const fileName = preserveOriginalName ? file.originalname : file.filename;
      const blobPath = this.generateFilePath(organizationId, categoryId, creditId, fileName);
      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

      let fileBuffer;
      if (file.buffer) {
        fileBuffer = file.buffer;
      } else if (file.path) {
        const fs = require("fs").promises;
        fileBuffer = await fs.readFile(file.path);
      } else {
        throw new CustomError("Invalid file object: no path or buffer", 400);
      }

      const fileHash = crypto
        .createHash("sha256")
        .update(fileBuffer)
        .digest("hex");

      const uploadResponse = await blockBlobClient.upload(fileBuffer, fileBuffer.length, {
        blobHTTPHeaders: {
          blobContentType: file.mimetype || "application/octet-stream",
          blobCacheControl: "private, max-age=31536000",
        },
        metadata: {
          organizationId: this.sanitizeMetadataValue(organizationId),
          categoryId: this.sanitizeMetadataValue(categoryId),
          creditId: this.sanitizeMetadataValue(creditId),
          originalName: this.sanitizeMetadataValue(file.originalname),
          fileHash,
          uploadedAt: new Date().toISOString(),
          service: "config-service",
        },
      });

      const fileInfo = {
        filename: path.basename(blobPath),
        originalName: file.originalname,
        blobPath,
        url: blockBlobClient.url,
        size: fileBuffer.length,
        mimeType: file.mimetype,
        hash: fileHash,
        uploadedAt: new Date(),
        etag: uploadResponse.etag,
      };

      logger.info(`File stored successfully in Azure: ${blobPath}`, {
        originalName: file.originalname,
        size: fileBuffer.length,
        organizationId,
        categoryId,
        creditId,
      });

      return fileInfo;
    } catch (error) {
      logger.error("Failed to store file in Azure:", error);
      throw error;
    }
  }

  async deleteFile(inputPathOrUrl) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);

      // Accept both full URL and blobPath. If URL, strip host and container name.
      let blobPath = inputPathOrUrl;
      try {
        if (typeof inputPathOrUrl === "string" && inputPathOrUrl.startsWith("http")) {
          const url = new URL(inputPathOrUrl);
          // URL path is like: /<container>/<blobPath>
          const pathParts = url.pathname.split("/").filter(Boolean);
          if (pathParts.length >= 2) {
            // remove the container name
            pathParts.shift();
            blobPath = pathParts.join("/");
          }
        }
      } catch (e) {
        // If URL parsing fails, proceed with given value as blobPath
      }

      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
      const deleteResponse = await blockBlobClient.delete();
      
      logger.info(`File deleted successfully from Azure: ${blobPath}`);
      return deleteResponse;
    } catch (error) {
      logger.error("Failed to delete file from Azure:", error);
      throw error;
    }
  }

  async getFileInfo(blobPath) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);
      
      const properties = await blockBlobClient.getProperties();
      
      return {
        blobPath,
        size: properties.contentLength,
        mimeType: properties.contentType,
        lastModified: properties.lastModified,
        metadata: properties.metadata,
        etag: properties.etag,
      };
    } catch (error) {
      logger.error("Failed to get file info from Azure:", error);
      throw error;
    }
  }

  async healthCheck() {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(this.containerName);
      await containerClient.getProperties();
      
      return {
        status: "healthy",
        storageType: "azure",
        containerName: this.containerName,
        timestamp: new Date(),
      };
    } catch (error) {
      logger.error("Azure storage health check failed:", error);
      return {
        status: "unhealthy",
        storageType: "azure",
        containerName: this.containerName,
        timestamp: new Date(),
        error: error.message,
      };
    }
  }
}

module.exports = AzureStorageService;
