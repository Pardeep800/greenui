const {
  BlobServiceClient,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");
const crypto = require("crypto");
const Logger = require("@leed-ai/logger");
const { CustomError } = require("@leed-ai/errors");

const logger = new Logger("profile-photo-service");

class ProfilePhotoService {
  constructor() {
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

    logger.info("Initializing ProfilePhotoService", {
      accountName: this.accountName ? "✓ Set" : "✗ Missing",
      accountKey: this.accountKey ? "✓ Set" : "✗ Missing",
    });

    if (!this.accountName || !this.accountKey) {
      logger.error("Azure storage credentials not configured", {
        accountName: !!this.accountName,
        accountKey: !!this.accountKey,
      });
      throw new CustomError("Azure storage credentials not configured", 500);
    }

    try {
      this.sharedKeyCredential = new StorageSharedKeyCredential(
        this.accountName,
        this.accountKey
      );
      this.blobServiceClient = new BlobServiceClient(
        `https://${this.accountName}.blob.core.windows.net`,
        this.sharedKeyCredential
      );

      logger.info("Azure Blob Service Client initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize Azure Blob Service Client:", error);
      throw new CustomError("Failed to initialize Azure storage client", 500);
    }

    this.containerName = "profile-photos";
    this.maxFileSize = 5 * 1024 * 1024;
    this.allowedTypes = ["jpg", "jpeg", "png", "gif", "webp"];
  }

  validateFile(file) {
    if (!file) {
      throw new CustomError("No file provided", 400);
    }

    if (file.size > this.maxFileSize) {
      throw new CustomError(
        `File size exceeds maximum allowed size of ${this.maxFileSize / (1024 * 1024)}MB`,
        400
      );
    }

    const fileExtension = file.originalname.split(".").pop().toLowerCase();

    if (!this.allowedTypes.includes(fileExtension)) {
      throw new CustomError(
        `File type not allowed. Supported types: ${this.allowedTypes.join(", ")}`,
        400
      );
    }
  }

  generateFileName(userId, originalName) {
    const timestamp = Date.now();
    const fileExtension = originalName.split(".").pop().toLowerCase();
    const hash = crypto
      .createHash("md5")
      .update(`${userId}-${timestamp}`)
      .digest("hex")
      .substring(0, 8);

    return `${userId}/${timestamp}-${hash}.${fileExtension}`;
  }

  sanitizeMetadataValue(value) {
    if (!value) return "";

    return value
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/[\r\n\t]/g, "")
      .replace(/[":]/g, "_")
      .trim()
      .substring(0, 8192);
  }

  async uploadProfilePhoto(file, userId) {
    try {
      logger.info(`Starting profile photo upload for user: ${userId}`, {
        fileName: file?.originalname,
        fileSize: file?.size,
        mimeType: file?.mimetype,
      });

      this.validateFile(file);

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );

      logger.info(`Creating/checking container: ${this.containerName}`);
      await containerClient.createIfNotExists({
        access: "blob",
      });

      const fileName = this.generateFileName(userId, file.originalname);
      const blockBlobClient = containerClient.getBlockBlobClient(fileName);

      let fileBuffer;
      if (file.buffer) {
        fileBuffer = file.buffer;
        logger.info("Using file buffer from memory");
      } else if (file.path) {
        logger.info("Reading file from path:", file.path);
        const fs = require("fs").promises;
        fileBuffer = await fs.readFile(file.path);
      } else {
        logger.error("Invalid file object: no path or buffer", file);
        throw new CustomError("Invalid file object: no path or buffer", 400);
      }

      const fileHash = crypto
        .createHash("md5")
        .update(fileBuffer)
        .digest("hex");

      const uploadOptions = {
        blobHTTPHeaders: {
          blobContentType: file.mimetype || "image/jpeg",
          blobCacheControl: "public, max-age=31536000",
        },
        metadata: {
          userId: this.sanitizeMetadataValue(userId),
          originalName: this.sanitizeMetadataValue(file.originalname),
          uploadDate: new Date().toISOString(),
          fileHash: fileHash,
          fileSize: file.size.toString(),
        },
      };

      logger.info(`Uploading to Azure Blob Storage: ${fileName}`);
      await blockBlobClient.upload(
        fileBuffer,
        fileBuffer.length,
        uploadOptions
      );

      const photoUrl = `https://${this.accountName}.blob.core.windows.net/${this.containerName}/${fileName}`;

      logger.info(`Profile photo uploaded successfully for user: ${userId}`, {
        userId,
        fileName,
        fileSize: file.size,
        photoUrl,
      });

      return {
        photoUrl,
        fileName,
        fileSize: file.size,
        uploadDate: new Date().toISOString(),
      };
    } catch (error) {
      logger.error("Error uploading profile photo:", {
        error: error.message,
        stack: error.stack,
        userId,
        fileName: file?.originalname,
      });

      if (error instanceof CustomError) {
        throw error;
      }

      if (error.code === "AuthenticationFailed") {
        throw new CustomError(
          "Azure authentication failed. Check storage credentials.",
          500
        );
      }
      if (error.code === "AccountNotFound") {
        throw new CustomError("Azure storage account not found.", 500);
      }
      if (error.code === "InvalidHeaderValue") {
        throw new CustomError("Invalid Azure storage configuration.", 500);
      }

      throw new CustomError(
        `Failed to upload profile photo: ${error.message}`,
        500
      );
    }
  }

  async deleteProfilePhoto(fileName) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );

      const blockBlobClient = containerClient.getBlockBlobClient(fileName);

      const exists = await blockBlobClient.exists();
      if (!exists) {
        logger.warn(`Profile photo not found for deletion: ${fileName}`);
        return false;
      }

      await blockBlobClient.delete();

      logger.info(`Profile photo deleted successfully: ${fileName}`);
      return true;
    } catch (error) {
      logger.error("Error deleting profile photo:", error);
      throw new CustomError("Failed to delete profile photo", 500);
    }
  }

  extractFileNameFromUrl(photoUrl) {
    if (!photoUrl) return null;

    try {
      const url = new URL(photoUrl);
      const pathParts = url.pathname.split("/");

      return pathParts.slice(2).join("/");
    } catch (error) {
      logger.warn(`Invalid photo URL format: ${photoUrl}`);
      return null;
    }
  }
}

module.exports = new ProfilePhotoService();
