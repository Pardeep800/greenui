const {
  BlobServiceClient,
  StorageSharedKeyCredential,
} = require("@azure/storage-blob");
const path = require("path");
const crypto = require("crypto");
const Logger = require("@leed-ai/logger");
const { generateUUID } = require("@leed-ai/utils");
const { CustomError } = require("@leed-ai/errors");

const logger = new Logger("document-service-azure-storage");

class AzureBlobStorageService {
  constructor() {
    this.accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    this.accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

    if (!this.accountName || !this.accountKey) {
      throw new CustomError("Azure storage credentials not configured", 500);
    }

    this.sharedKeyCredential = new StorageSharedKeyCredential(
      this.accountName,
      this.accountKey
    );
    this.blobServiceClient = new BlobServiceClient(
      `https://${this.accountName}.blob.core.windows.net`,
      this.sharedKeyCredential
    );

    this.hotStorageTier = "Hot";
    this.coldStorageTier = "Cold";
    this.maxFileSize =
      (parseInt(process.env.MAX_FILE_SIZE) || 50) * 1024 * 1024;
    this.allowedTypes = (
      process.env.ALLOWED_FILE_TYPES ||
      "pdf,doc,docx,xlsx,jpg,jpeg,png,txt,csv,ppt,pptx,xls,xlsm,xlsb"
    ).split(",");

    this.createProjectContainer = this.createProjectContainer.bind(this);
    this.createFolderStructure = this.createFolderStructure.bind(this);
    this.storeFile = this.storeFile.bind(this);
    this.moveProjectToColdStorage = this.moveProjectToColdStorage.bind(this);
    this.getContainerName = this.getContainerName.bind(this);
    this.getBlobPath = this.getBlobPath.bind(this);
    this.validateFile = this.validateFile.bind(this);
  }

  sanitizeMetadataValue(value) {
    if (typeof value !== "string") {
      value = String(value);
    }
    return Buffer.from(value, "utf8").toString("base64");
  }

  deserializeMetadataValue(value) {
    try {
      return Buffer.from(value, "base64").toString("utf8");
    } catch (error) {
      return value;
    }
  }

  async createProjectContainer(projectId) {
    try {
      const containerName = this.getContainerName(projectId);
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);

      const createResponse = await containerClient.createIfNotExists({
        metadata: {
          projectId,
          createdAt: new Date().toISOString(),
          storageType: "hot",
        },
      });

      await this.createFolderStructure(containerClient, projectId);

      logger.info(`Project container created: ${containerName}`, { projectId });
      return { containerName, created: createResponse.succeeded };
    } catch (error) {
      logger.error("Failed to create project container:", error);
      throw new CustomError(
        `Failed to create project container: ${error.message}`,
        500
      );
    }
  }

  async createFolderStructure(containerClient, projectId) {
    const folders = ["input/", "output/"];

    for (const folder of folders) {
      const blobName = `${folder}.placeholder`;
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);

      await blockBlobClient.upload("", 0, {
        metadata: {
          projectId,
          folderType: folder.replace("/", ""),
          isPlaceholder: "true",
        },
      });
    }
  }

  async storeFile(file, options = {}) {
    try {
      const {
        category = "general",
        projectId,
        credit = null,
        contractorId = null,
        preserveOriginalName = true,
        folderType = "Upload",
        organizationId = null,
        userId = null,
      } = options;

      if (!projectId) {
        throw new CustomError("Project ID is required for file storage", 400);
      }

      this.validateFile(file);

      const orgId =
        organizationId ||
        (await this.getOrganizationId(userId, options.userContext));

      const containerName = this.getContainerName();
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);

      await containerClient.createIfNotExists();

      const fileName = file.originalname;

      const blobPath = this.getOrganizedBlobPath(
        orgId,
        projectId,
        folderType,
        fileName,
        category,
        credit
      );

      const versionInfo = await this.handleFileVersioning(
        containerClient,
        blobPath,
        orgId,
        projectId,
        fileName,
        credit
      );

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

      const uploadResponse = await blockBlobClient.upload(
        fileBuffer,
        fileBuffer.length,
        {
          blobHTTPHeaders: {
            blobContentType: file.mimetype,
          },
          metadata: {
            originalName: this.sanitizeMetadataValue(file.originalname),
            category,
            projectId,
            organizationId: orgId,
            contractorId: contractorId || "",
            fileHash,
            uploadedAt: new Date().toISOString(),
            storageType: "hot",
            folderType,
            version: versionInfo.nextVersion.toString(),
            hasArchivedVersion: versionInfo.hasExisting.toString(),
            archivedPath: versionInfo.archivedPath || "",
          },
          tier: this.hotStorageTier,
        }
      );

      const fileInfo = {
        filename: fileName,
        originalName: file.originalname,
        blobPath,
        containerName,
        url: blockBlobClient.url,
        size: fileBuffer.length,
        mimeType: file.mimetype,
        hash: fileHash,
        storedAt: new Date(),
        storageType: "hot",
        etag: uploadResponse.etag,
        versionId: uploadResponse.versionId,
        version: versionInfo.nextVersion,
        organizationId: orgId,
        projectId: projectId,
        folderType: folderType,
        userId: userId,
        archivedVersion: versionInfo.hasExisting
          ? versionInfo.nextVersion - 1
          : null,
      };

      logger.info(`File stored in hot storage: ${fileName}`, {
        size: fileBuffer.length,
        mimeType: file.mimetype,
        category,
        projectId,
        blobPath,
      });

      return fileInfo;
    } catch (error) {
      logger.error("Azure blob file storage failed:", error);
      throw error;
    }
  }

  async moveProjectToColdStorage(projectId) {
    try {
      const containerName = this.getContainerName(projectId);
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);

      let movedCount = 0;
      const blobs = containerClient.listBlobsFlat({
        includeMetadata: true,
        includeTags: true,
      });

      for await (const blob of blobs) {
        if (blob.metadata?.isPlaceholder === "true") {
          continue;
        }

        const blockBlobClient = containerClient.getBlockBlobClient(blob.name);

        await blockBlobClient.setAccessTier(this.coldStorageTier);

        const updatedMetadata = {
          ...blob.metadata,
          storageType: "cold",
          archivedAt: new Date().toISOString(),
        };

        await blockBlobClient.setMetadata(updatedMetadata);
        movedCount++;
      }

      await containerClient.setMetadata({
        projectId,
        storageType: "cold",
        archivedAt: new Date().toISOString(),
        documentsCount: movedCount.toString(),
      });

      logger.info(`Project moved to cold storage: ${projectId}`, {
        containerName,
        documentsCount: movedCount,
      });

      return { projectId, containerName, documentsCount: movedCount };
    } catch (error) {
      logger.error(
        `Failed to move project ${projectId} to cold storage:`,
        error
      );
      throw new CustomError(
        `Failed to archive project documents: ${error.message}`,
        500
      );
    }
  }

  async retrieveFile(projectId, blobPath) {
    try {
      const containerName = this.getContainerName(projectId);
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);
      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

      const properties = await blockBlobClient.getProperties();

      if (properties.accessTier === this.coldStorageTier) {
        logger.warn(`Cold storage retrieval requested: ${blobPath}`, {
          projectId,
          accessTier: properties.accessTier,
          note: "Cold storage retrieval should be manual process as per architecture",
        });
      }

      const downloadResponse = await blockBlobClient.download();
      const downloaded = await this.streamToBuffer(
        downloadResponse.readableStreamBody
      );

      return {
        buffer: downloaded,
        properties: {
          contentType: properties.contentType,
          contentLength: properties.contentLength,
          lastModified: properties.lastModified,
          etag: properties.etag,
          metadata: properties.metadata,
          accessTier: properties.accessTier,
        },
      };
    } catch (error) {
      logger.error(`Failed to retrieve file: ${blobPath}`, error);
      throw new CustomError(`Failed to retrieve file: ${error.message}`, 404);
    }
  }

  async deleteFile(projectId, blobPath) {
    try {
      const containerName = this.getContainerName(projectId);
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);
      const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

      const deleteResponse = await blockBlobClient.deleteIfExists();

      logger.info(`File deleted: ${blobPath}`, {
        projectId,
        deleted: deleteResponse.succeeded,
      });
      return deleteResponse.succeeded;
    } catch (error) {
      logger.error(`Failed to delete file: ${blobPath}`, error);
      throw new CustomError(`Failed to delete file: ${error.message}`, 500);
    }
  }

  async getProjectStorageStats(projectId) {
    try {
      const containerName = this.getContainerName(projectId);
      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);

      const stats = {
        projectId,
        containerName,
        totalFiles: 0,
        totalSize: 0,
        hotStorageFiles: 0,
        coldStorageFiles: 0,
        hotStorageSize: 0,
        coldStorageSize: 0,
        byCategory: {},
        byType: {},
      };

      const blobs = containerClient.listBlobsFlat({
        includeMetadata: true,
      });

      for await (const blob of blobs) {
        if (blob.metadata?.isPlaceholder === "true") {
          continue;
        }

        const category = blob.metadata?.category || "unknown";
        const extension =
          path.extname(blob.name).toLowerCase().slice(1) || "unknown";
        const storageType = blob.metadata?.storageType || "unknown";

        stats.totalFiles++;
        stats.totalSize += blob.properties.contentLength;

        if (storageType === "hot") {
          stats.hotStorageFiles++;
          stats.hotStorageSize += blob.properties.contentLength;
        } else if (storageType === "cold") {
          stats.coldStorageFiles++;
          stats.coldStorageSize += blob.properties.contentLength;
        }

        if (!stats.byCategory[category]) {
          stats.byCategory[category] = { files: 0, size: 0 };
        }
        stats.byCategory[category].files++;
        stats.byCategory[category].size += blob.properties.contentLength;

        if (!stats.byType[extension]) {
          stats.byType[extension] = { files: 0, size: 0 };
        }
        stats.byType[extension].files++;
        stats.byType[extension].size += blob.properties.contentLength;
      }

      return stats;
    } catch (error) {
      logger.error(
        `Failed to get storage stats for project ${projectId}:`,
        error
      );
      throw new CustomError(
        `Failed to get storage statistics: ${error.message}`,
        500
      );
    }
  }

  getContainerName(projectId) {
    return process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
  }

  getBlobPath(folderType, category, fileName, contractorId, organizationId) {
    let path = folderType || "Upload";

    if (contractorId) {
      path += `/contractors/${contractorId}`;
    }

    return `${path}/${fileName}`;
  }

  getOrganizedBlobPath(
    organizationId,
    projectId,
    folderType = "Upload",
    fileName,
    category = null,
    credit = null
  ) {
    // If category and credit are provided, use LEED structure
    if (category && credit) {
      return `${organizationId}/${projectId}/${category}/${credit}/${folderType}/${fileName}`;
    }

    // Fallback to old structure for backwards compatibility
    return `${organizationId}/${projectId}/${folderType}/${fileName}`;
  }

  validateFile(file) {
    const fileSize = file.size || (file.buffer && file.buffer.length) || 0;
    if (fileSize > this.maxFileSize) {
      throw new CustomError(
        `File size ${this.formatFileSize(fileSize)} exceeds maximum allowed size ${this.formatFileSize(this.maxFileSize)}`,
        400
      );
    }

    const fileExtension = path
      .extname(file.originalname)
      .toLowerCase()
      .slice(1);
    if (!this.allowedTypes.includes(fileExtension)) {
      throw new CustomError(
        `File type "${fileExtension}" not allowed. Allowed types: ${this.allowedTypes.join(", ")}`,
        400
      );
    }

    if (!file.originalname || file.originalname.trim() === "") {
      throw new CustomError("Invalid filename", 400);
    }

    if (
      file.originalname.includes("..") ||
      file.originalname.includes("/") ||
      file.originalname.includes("\\")
    ) {
      throw new CustomError(
        "Invalid filename: contains illegal characters",
        400
      );
    }

    return true;
  }

  async streamToBuffer(readableStream) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      readableStream.on("data", (data) => {
        chunks.push(data instanceof Buffer ? data : Buffer.from(data));
      });
      readableStream.on("end", () => {
        resolve(Buffer.concat(chunks));
      });
      readableStream.on("error", reject);
    });
  }

  formatFileSize(bytes) {
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    if (bytes === 0) return "0 Bytes";
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  }

  async handleFileVersioning(
    containerClient,
    blobPath,
    organizationId,
    projectId,
    originalName
  ) {
    try {
      const existingBlobClient = containerClient.getBlockBlobClient(blobPath);
      const exists = await existingBlobClient.exists();

      if (exists) {
        logger.info(`File already exists, creating version: ${blobPath}`);

        const properties = await existingBlobClient.getProperties();
        const currentVersion = properties.metadata?.version
          ? parseInt(properties.metadata.version)
          : 1;
        const nextVersion = currentVersion + 1;

        const fileExtension = path.extname(originalName);
        const baseName = path.basename(originalName, fileExtension);
        const versionedFileName = `${baseName}_v${currentVersion}${fileExtension}`;
        const archivePath = `${organizationId}/${projectId}/Archive/${versionedFileName}`;

        const archiveBlobClient =
          containerClient.getBlockBlobClient(archivePath);
        const copyResponse = await archiveBlobClient.beginCopyFromURL(
          existingBlobClient.url
        );
        await copyResponse.pollUntilDone();

        await archiveBlobClient.setMetadata({
          ...properties.metadata,
          version: currentVersion.toString(),
          archivedAt: new Date().toISOString(),
          isArchived: "true",
        });

        logger.info(
          `File archived as version ${currentVersion}: ${archivePath}`
        );

        return {
          hasExisting: true,
          nextVersion,
          archivedPath: archivePath,
        };
      }

      return {
        hasExisting: false,
        nextVersion: 1,
      };
    } catch (error) {
      logger.error("Error handling file versioning:", error);
      throw error;
    }
  }

  async getOrganizationId(userId, userContext = null) {
    if (userContext && userContext.organizationId) {
      return userContext.organizationId;
    }

    return process.env.DEFAULT_ORGANIZATION_ID || "default-org";
  }
}

module.exports = new AzureBlobStorageService();
