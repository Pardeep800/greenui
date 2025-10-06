const { BlobServiceClient } = require("@azure/storage-blob");
const Logger = require("@leed-ai/logger");
const { CustomError } = require("@leed-ai/errors");
const crypto = require("crypto");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("auth-service-logo-service");

class LogoService {
  constructor() {
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    this.containerName =
      process.env.AZURE_LOGOS_CONTAINER || "organization-logos";

    logger.info("Initializing LogoService", {
      hasAccountName: !!this.accountName,
      hasAccountKey: !!this.accountKey,
      containerName: this.containerName,
      accountName: this.accountName,
      accountKeyLength: this.accountKey ? this.accountKey.length : 0,
    });

    if (!this.accountName || !this.accountKey) {
      logger.error("Azure storage credentials missing", {
        AZURE_STORAGE_ACCOUNT_NAME: this.accountName ? "SET" : "MISSING",
        AZURE_STORAGE_ACCOUNT_KEY: this.accountKey ? "SET" : "MISSING",
        availableEnvVars: Object.keys(process.env).filter((k) =>
          k.includes("AZURE")
        ),
      });
      this.blobServiceClient = null;
      return;
    }

    const { StorageSharedKeyCredential } = require("@azure/storage-blob");

    this.sharedKeyCredential = new StorageSharedKeyCredential(
      this.accountName,
      this.accountKey
    );

    this.blobServiceClient = new BlobServiceClient(
      `https://${this.accountName}.blob.core.windows.net`,
      this.sharedKeyCredential
    );

    this.initializeContainer();
  }

  async initializeContainer() {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      await containerClient.createIfNotExists({
        access: "blob",
      });
      logger.info(`Logo container initialized: ${this.containerName}`);
    } catch (error) {
      logger.error("Failed to initialize logo container:", error);
    }
  }

  async uploadLogo(organizationId, file, logoType = "primary") {
    try {
      logger.info("Starting logo upload", {
        organizationId,
        logoType,
        hasFile: !!file,
        fileName: file?.originalname,
        fileSize: file?.buffer?.length,
        hasBlobServiceClient: !!this.blobServiceClient,
        containerName: this.containerName,
      });

      if (!this.blobServiceClient) {
        throw new CustomError("Azure storage not configured", 500);
      }

      this.validateLogoFile(file);

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );

      const fileExtension = path.extname(file.originalname).toLowerCase();
      const uniqueId = uuidv4();
      const filename = `${organizationId}/${logoType}/${uniqueId}${fileExtension}`;

      logger.info("About to upload to Azure", {
        filename,
        containerName: this.containerName,
        accountName: this.accountName,
      });

      const blockBlobClient = containerClient.getBlockBlobClient(filename);

      const fileHash = crypto
        .createHash("sha256")
        .update(file.buffer)
        .digest("hex");

      await blockBlobClient.upload(file.buffer, file.buffer.length, {
        blobHTTPHeaders: {
          blobContentType: file.mimetype,
          blobCacheControl: "public, max-age=31536000",
        },
        metadata: {
          organizationId,
          logoType,
          originalName: this.sanitizeMetadataValue(file.originalname),
          fileHash,
          uploadedAt: new Date().toISOString(),
        },
      });

      const logoInfo = {
        filename,
        originalName: file.originalname,
        url: blockBlobClient.url,
        size: file.buffer.length,
        mimeType: file.mimetype,
        hash: fileHash,
        uploadedAt: new Date(),
      };

      logger.info("Logo uploaded to Azure", {
        organizationId,
        logoType,
        filename,
        size: file.buffer.length,
      });

      return logoInfo;
    } catch (error) {
      logger.error("Logo upload failed:", error);
      throw new CustomError(`Logo upload failed: ${error.message}`, 500);
    }
  }

  async deleteLogo(organizationId, filename) {
    try {
      if (!this.blobServiceClient) {
        throw new CustomError("Azure storage not configured", 500);
      }

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      const blockBlobClient = containerClient.getBlockBlobClient(filename);

      await blockBlobClient.deleteIfExists();

      logger.info("Logo deleted from Azure", {
        organizationId,
        filename,
      });
    } catch (error) {
      logger.error("Logo deletion failed:", error);
      throw new CustomError(`Logo deletion failed: ${error.message}`, 500);
    }
  }

  async getLogoUrl(organizationId, logoType = "primary") {
    try {
      if (!this.blobServiceClient) {
        return null;
      }

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      const prefix = `${organizationId}/${logoType}/`;

      for await (const blob of containerClient.listBlobsFlat({ prefix })) {
        const blockBlobClient = containerClient.getBlockBlobClient(blob.name);
        return blockBlobClient.url;
      }

      return null;
    } catch (error) {
      logger.error("Failed to get logo URL:", error);
      return null;
    }
  }

  validateLogoFile(file) {
    const maxSize = (process.env.MAX_FILE_SIZE || 50) * 1024 * 1024;
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
    ];

    if (!file || !file.buffer) {
      throw new CustomError("Invalid file", 400);
    }

    if (file.buffer.length > maxSize) {
      throw new CustomError("File size too large. Maximum size is 5MB", 400);
    }

    if (!allowedTypes.includes(file.mimetype)) {
      throw new CustomError("Invalid file type. Only images are allowed", 400);
    }

    if (!this.isValidImageBuffer(file.buffer)) {
      throw new CustomError("Invalid image file", 400);
    }
  }

  isValidImageBuffer(buffer) {
    const signatures = {
      jpeg: [0xff, 0xd8, 0xff],
      png: [0x89, 0x50, 0x4e, 0x47],
      gif: [0x47, 0x49, 0x46],
      webp: [0x52, 0x49, 0x46, 0x46],
    };

    for (const [format, signature] of Object.entries(signatures)) {
      if (signature.every((byte, index) => buffer[index] === byte)) {
        return true;
      }
    }

    return false;
  }

  sanitizeMetadataValue(value) {
    if (!value || typeof value !== "string") {
      return "unknown";
    }

    return value
      .replace(/[\u00A0\u200B-\u200D\u2060\uFEFF]/g, " ")
      .replace(/[^\x20-\x7E]/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 256);
  }
}

module.exports = new LogoService();
