const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions, StorageSharedKeyCredential } = require("@azure/storage-blob");
const Logger = require("@leed-ai/logger");
const { LEED_PROJECT_STRUCTURE } = require("@leed-ai/utils");

const logger = new Logger("azure-blob-service");

class AzureBlobService {
  constructor() {
    this.blobServiceClient = null;
    this.initializeClient();
  }

  formatLeedStructureForResponse(structure) {
    const leedCategories = [];

    for (const [key, value] of Object.entries(structure)) {
      if (typeof value === "object" && value !== null) {
        const category = {
          id: key,
          name: value.name || key,
          subfolders: [],
        };

        if (value.subfolders && typeof value.subfolders === "object") {
          category.subfolders = this.extractSubfolders(value.subfolders);
        }

        leedCategories.push(category);
      }
    }

    return leedCategories;
  }

  extractSubfolders(subfolders) {
    const folders = [];

    for (const [key, value] of Object.entries(subfolders)) {
      if (typeof value === "string") {
        folders.push({
          id: key,
          name: value,
          subfolders: [],
        });
      } else if (typeof value === "object" && value !== null) {
        const folder = {
          id: key,
          name: value.name || key,
          subfolders: value.subfolders
            ? this.extractSubfolders(value.subfolders)
            : [],
        };
        folders.push(folder);
      }
    }

    return folders;
  }

  initializeClient() {
    try {
      const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

      if (!connectionString) {
        logger.warn(
          "Azure Storage connection string not found, using local storage fallback"
        );
        return;
      }

      this.blobServiceClient =
        BlobServiceClient.fromConnectionString(connectionString);
      logger.info("Azure Blob Service client initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize Azure Blob Service client:", error);
      throw new Error("Azure Blob Service initialization failed");
    }
  }

  async createProjectStructure({
    containerName,
    organizationName,
    organizationId,
    userId,
    projectId,
    projectName = "default-project",
  }) {
    try {
      if (!containerName) {
        throw new Error("Container name is required");
      }
      if (!projectName) {
        projectName = "default-project";
      }
      if (!organizationName) {
        organizationName = "default-company";
        logger.warn("Company name not provided, using default");
      }
      if (!organizationId) {
        logger.warn("Organization ID not provided, using default");
        throw new Error(
          "Organization ID is required for creating project structure"
        );
      }
      if (!userId) {
        throw new Error("User ID is required");
      }

      if (!this.blobServiceClient) {
        logger.warn(
          "Azure Blob Service not configured, returning mock structure"
        );
        return this.createMockStructure({
          containerName,
          organizationName,
          organizationId,
          userId,
          projectId,
          projectName,
        });
      }

      const containerClient = await this.createContainer(containerName);

      const basePath = `${this.sanitizeFolderName(organizationId)}/${projectId}`;

      const createdFolders = [];

      const basicFolders = ["Upload", "Archive", "Output"];
      for (const folder of basicFolders) {
        const folderPath = `${basePath}/${folder}/`;
        await this.createPlaceholderFile(
          containerClient,
          folderPath,
          "you-can-delete-me.txt"
        );
        createdFolders.push(folderPath);
      }

      const leedFolders = await this.createLeedStructureRecursively(
        containerClient,
        basePath,
        LEED_PROJECT_STRUCTURE
      );

      createdFolders.push(...leedFolders);

      const metadata = {
        organizationName,
        userId,
        projectName,
        organizationId,
        projectId: projectId || "default-project",
        createdAt: new Date().toISOString(),
        totalFolders: createdFolders.length,
        basePath,
      };

      await this.storeMetadata(
        containerClient,
        `${basePath}/project-metadata.json`,
        metadata
      );

      logger.info("Project structure created successfully", {
        containerName,
        organizationName,
        organizationId,
        userId,
        projectName,
        projectId,
        totalFolders: createdFolders.length,
        basePath,
      });

      return {
        container: containerName,
        basePath,
        folders: {
          upload: `${basePath}/Upload/`,
          archive: `${basePath}/Archive/`,
          output: `${basePath}/Output/`,
        },
        leedStructure: this.formatLeedStructureForResponse(
          LEED_PROJECT_STRUCTURE
        ),
        allFolders: createdFolders,
        metadata,
        totalFolders: createdFolders.length,
      };
    } catch (error) {
      logger.error("Failed to create project structure:", error);
      throw error;
    }
  }

  async createLeedStructureRecursively(
    containerClient,
    basePath,
    structure,
    currentPath = ""
  ) {
    const createdFolders = [];

    for (const [key, value] of Object.entries(structure)) {
      if (typeof value === "object" && value !== null) {
        const folderName = value.name || key;
        const folderPath = currentPath
          ? `${currentPath}/${folderName}`
          : folderName;
        const fullPath = `${basePath}/${folderPath}/`;

        await this.createPlaceholderFile(
          containerClient,
          fullPath,
          "you-can-delete-me.txt"
        );
        createdFolders.push(fullPath);

        if (value.subfolders && typeof value.subfolders === "object") {
          const subFolders = await this.createLeedStructureRecursively(
            containerClient,
            basePath,
            value.subfolders,
            folderPath
          );
          createdFolders.push(...subFolders);
        }
      } else if (typeof value === "string") {
        const folderPath = currentPath ? `${currentPath}/${value}` : value;
        const fullPath = `${basePath}/${folderPath}/`;

        await this.createPlaceholderFile(
          containerClient,
          fullPath,
          "you-can-delete-me.txt"
        );
        createdFolders.push(fullPath);
      }
    }

    return createdFolders;
  }

  async createPlaceholderFile(containerClient, folderPath, fileName) {
    try {
      const blobName = `${folderPath}${fileName}`;
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);

      const placeholderContent = `This file maintains the folder structure in Azure Blob Storage.

Folder: ${folderPath}
Created: ${new Date().toISOString()}

You can delete this file once you upload actual documents to this folder.`;

      await blockBlobClient.upload(
        placeholderContent,
        placeholderContent.length,
        {
          blobHTTPHeaders: {
            blobContentType: "text/plain",
          },
          metadata: {
            purpose: "folder-structure-placeholder",
            folder: folderPath,
            createdAt: new Date().toISOString(),
          },
        }
      );
    } catch (error) {
      logger.error(
        `Failed to create placeholder file ${folderPath}${fileName}:`,
        error
      );
      throw error;
    }
  }

  async createContainer(containerName) {
    try {
      if (!this.blobServiceClient) {
        throw new Error("Azure Blob Service client not initialized");
      }

      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);

      const createResponse = await containerClient.createIfNotExists();

      if (createResponse.succeeded) {
        logger.info("Container created", { containerName });
      } else {
        logger.info("Container already exists", { containerName });
      }

      return containerClient;
    } catch (error) {
      logger.error("Failed to create container:", error);
      throw new Error(`Failed to create container: ${error.message}`);
    }
  }

  async storeMetadata(containerClient, metadataPath, metadata) {
    try {
      const metadataContent = JSON.stringify(metadata, null, 2);
      const blockBlobClient = containerClient.getBlockBlobClient(metadataPath);

      await blockBlobClient.upload(metadataContent, metadataContent.length, {
        blobHTTPHeaders: {
          blobContentType: "application/json",
        },
        metadata: {
          purpose: "project-metadata",
          version: "1.0",
          createdAt: new Date().toISOString(),
        },
      });

      logger.info("Project metadata stored", { metadataPath });
    } catch (error) {
      logger.error("Failed to store metadata:", error);
      throw error;
    }
  }

  sanitizeFolderName(name) {
    if (!name || typeof name !== "string") {
      return "default-folder";
    }
    return name
      .replace(/[^a-zA-Z0-9\-_\s]/g, "")
      .replace(/\s+/g, "-")
      .toLowerCase()
      .substring(0, 50);
  }

  createMockStructure({
    containerName,
    organizationName,
    organizationId,
    userId,
    projectId,
    projectName,
  }) {
    organizationName = organizationName || "default-company";
    projectName = projectName || "default-project";

    const basePath = `${this.sanitizeFolderName(organizationId)}/${projectId}`;

    return {
      container: containerName,
      basePath,
      folders: {
        upload: `${basePath}/Upload/`,
        archive: `${basePath}/Archive/`,
        output: `${basePath}/Output/`,
      },
      leedStructure: this.formatLeedStructureForResponse(
        LEED_PROJECT_STRUCTURE
      ),
      allFolders: [
        `${basePath}/Upload/`,
        `${basePath}/Archive/`,
        `${basePath}/Output/`,
        `${basePath}/0. PI/Upload/`,
        `${basePath}/1. IP/1. IPcr1 Integrative Process/`,
      ],
      metadata: {
        organizationName,
        userId,
        projectId: projectId || "default-project",
        projectName,
        createdAt: new Date().toISOString(),
        mode: "mock",
        note: "Azure Blob Storage not configured - using mock structure",
      },
      totalFolders: 25,
    };
  }

  async getFolderStructure(containerName) {
    try {
      if (!this.blobServiceClient) {
        return null;
      }

      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);
      const folders = [];

      for await (const blob of containerClient.listBlobsFlat()) {
        if (
          blob.name.endsWith("you-can-delete-me.txt") ||
          blob.name.endsWith("project-metadata.json")
        ) {
          const folderPath = blob.name.substring(0, blob.name.lastIndexOf("/"));
          if (folderPath && !folders.includes(folderPath)) {
            folders.push(folderPath);
          }
        }
      }

      return {
        container: containerName,
        folders: folders.sort(),
        totalFolders: folders.length,
      };
    } catch (error) {
      logger.error("Failed to get folder structure:", error);
      return null;
    }
  }

  async getProjectStorageDetails({
    containerName,
    basePath,
    organizationId,
    projectId,
    filters = {},
  }) {
    try {
      if (!this.blobServiceClient) {
        logger.warn(
          "Azure Blob Service not configured, returning mock storage data"
        );
        return this.getMockStorageDetails({
          organizationId,
          projectId,
          filters,
        });
      }

      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);
      const allFiles = [];
      let totalSize = 0;

      for await (const blob of containerClient.listBlobsFlat({
        prefix: basePath,
      })) {
        if (
          blob.name.endsWith("you-can-delete-me.txt") ||
          blob.name.endsWith("project-metadata.json")
        ) {
          continue;
        }

        const blobClient = containerClient.getBlobClient(blob.name);
        const properties = await blobClient.getProperties();

        const fileInfo = {
          fileName: blob.name.split("/").pop(),
          filePath: blob.name,
          fileSize: blob.properties.contentLength || 0,
          mimeType: blob.properties.contentType || "application/octet-stream",
          lastModified: blob.properties.lastModified,
          uploadedBy: properties.metadata?.uploadedBy || "unknown",
          folderType: this.extractFolderType(blob.name, basePath),
          extension: blob.name.split(".").pop()?.toLowerCase() || "",
          isDeleted: properties.metadata?.isDeleted === "true",
          createdAt:
            properties.metadata?.createdAt || blob.properties.createdOn,
        };

        const fileSizeFormatted = this.formatBytes(fileInfo.fileSize);
        fileInfo.fileSizeFormatted = fileSizeFormatted.formatted;
        fileInfo.fileSizeValue = fileSizeFormatted.value;
        fileInfo.fileSizeUnit = fileSizeFormatted.unit;

        if (this.matchesFilters(fileInfo, filters)) {
          allFiles.push(fileInfo);
          totalSize += fileInfo.fileSize;
        }
      }

      const extensionBreakdown = this.calculateExtensionBreakdown(allFiles);
      const folderBreakdown = this.calculateFolderBreakdown(allFiles);
      const totalSizeFormatted = this.formatBytes(totalSize);

      return {
        projectId,
        organizationId,
        storagePath: `${process.env.AZURE_STORAGE_ACCOUNT_NAME}/${basePath}`,
        totalFiles: allFiles.length,
        totalSize,
        totalSizeFormatted: totalSizeFormatted.formatted,
        totalSizeValue: totalSizeFormatted.value,
        totalSizeUnit: totalSizeFormatted.unit,
        files: allFiles,
        extensionBreakdown,
        folderBreakdown,
        summary: {
          totalUploadFiles: allFiles.filter((f) => f.folderType === "Upload")
            .length,
          totalArchiveFiles: allFiles.filter((f) => f.folderType === "Archive")
            .length,
          totalOutputFiles: allFiles.filter((f) => f.folderType === "Output")
            .length,
          totalLeedFiles: allFiles.filter((f) =>
            f.folderType.startsWith("LEED")
          ).length,
        },
        lastUpdated: new Date().toISOString(),
      };
    } catch (error) {
      logger.error("Failed to get project storage details:", error);
      throw error;
    }
  }

  extractFolderType(blobName, basePath) {
    const relativePath = blobName.replace(`${basePath}/`, "");
    const pathParts = relativePath.split("/");

    if (pathParts.length > 0) {
      const firstFolder = pathParts[0];
      if (["Upload", "Archive", "Output"].includes(firstFolder)) {
        return firstFolder;
      } else {
        return `LEED-${firstFolder}`;
      }
    }

    return "Unknown";
  }

  matchesFilters(fileInfo, filters) {
    if (filters.extension && filters.extension.length > 0) {
      if (!filters.extension.includes(fileInfo.extension)) {
        return false;
      }
    }

    if (filters.folderType && fileInfo.folderType !== filters.folderType) {
      return false;
    }

    if (filters.startDate || filters.endDate) {
      const fileDate = new Date(fileInfo.lastModified);
      if (filters.startDate && fileDate < new Date(filters.startDate)) {
        return false;
      }
      if (filters.endDate && fileDate > new Date(filters.endDate)) {
        return false;
      }
    }

    if (
      filters.isDeleted !== undefined &&
      fileInfo.isDeleted !== filters.isDeleted
    ) {
      return false;
    }

    return true;
  }

  formatBytes(bytes) {
    if (bytes === 0) return { value: 0, unit: "B", formatted: "0 B" };

    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = parseFloat((bytes / Math.pow(k, i)).toFixed(2));

    return {
      value,
      unit: sizes[i],
      formatted: `${value} ${sizes[i]}`,
    };
  }

  calculateExtensionBreakdown(files) {
    const breakdown = {};
    files.forEach((file) => {
      const ext = file.extension || "unknown";
      if (!breakdown[ext]) {
        breakdown[ext] = { count: 0, size: 0 };
      }
      breakdown[ext].count++;
      breakdown[ext].size += file.fileSize;
    });

    Object.keys(breakdown).forEach((ext) => {
      const sizeInfo = this.formatBytes(breakdown[ext].size);
      breakdown[ext].sizeFormatted = sizeInfo.formatted;
      breakdown[ext].sizeValue = sizeInfo.value;
      breakdown[ext].sizeUnit = sizeInfo.unit;
    });

    return breakdown;
  }

  calculateFolderBreakdown(files) {
    const breakdown = {};
    files.forEach((file) => {
      const folder = file.folderType || "unknown";
      if (!breakdown[folder]) {
        breakdown[folder] = { count: 0, size: 0 };
      }
      breakdown[folder].count++;
      breakdown[folder].size += file.fileSize;
    });

    Object.keys(breakdown).forEach((folder) => {
      const sizeInfo = this.formatBytes(breakdown[folder].size);
      breakdown[folder].sizeFormatted = sizeInfo.formatted;
      breakdown[folder].sizeValue = sizeInfo.value;
      breakdown[folder].sizeUnit = sizeInfo.unit;
    });

    return breakdown;
  }

  getMockStorageDetails({ organizationId, projectId, filters }) {
    const mockFiles = [
      {
        fileName: "sample-document.pdf",
        filePath: `${organizationId}/${projectId}/Upload/sample-document.pdf`,
        fileSize: 1024000,
        mimeType: "application/pdf",
        lastModified: new Date(),
        uploadedBy: "mock-user",
        folderType: "Upload",
        extension: "pdf",
        isDeleted: false,
        createdAt: new Date().toISOString(),
      },
      {
        fileName: "project-plan.xlsx",
        filePath: `${organizationId}/${projectId}/Upload/project-plan.xlsx`,
        fileSize: 512000,
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        lastModified: new Date(),
        uploadedBy: "mock-user",
        folderType: "Upload",
        extension: "xlsx",
        isDeleted: false,
        createdAt: new Date().toISOString(),
      },
    ];

    mockFiles.forEach((file) => {
      const fileSizeFormatted = this.formatBytes(file.fileSize);
      file.fileSizeFormatted = fileSizeFormatted.formatted;
      file.fileSizeValue = fileSizeFormatted.value;
      file.fileSizeUnit = fileSizeFormatted.unit;
    });

    const filteredFiles = mockFiles.filter((file) =>
      this.matchesFilters(file, filters)
    );
    const totalSize = filteredFiles.reduce(
      (sum, file) => sum + file.fileSize,
      0
    );
    const totalSizeFormatted = this.formatBytes(totalSize);

    return {
      projectId,
      organizationId,
      storagePath: `mock-storage/${organizationId}/${projectId}`,
      totalFiles: filteredFiles.length,
      totalSize,
      totalSizeFormatted: totalSizeFormatted.formatted,
      totalSizeValue: totalSizeFormatted.value,
      totalSizeUnit: totalSizeFormatted.unit,
      files: filteredFiles,
      extensionBreakdown: this.calculateExtensionBreakdown(filteredFiles),
      folderBreakdown: this.calculateFolderBreakdown(filteredFiles),
      summary: {
        totalUploadFiles: filteredFiles.filter((f) => f.folderType === "Upload")
          .length,
        totalArchiveFiles: filteredFiles.filter(
          (f) => f.folderType === "Archive"
        ).length,
        totalOutputFiles: filteredFiles.filter((f) => f.folderType === "Output")
          .length,
        totalLeedFiles: filteredFiles.filter((f) =>
          f.folderType.startsWith("LEED")
        ).length,
      },
      lastUpdated: new Date().toISOString(),
      note: "Mock data - Azure Blob Storage not configured",
    };
  }

  async deleteContainer(containerName) {
    try {
      if (!this.blobServiceClient) {
        throw new Error("Azure Blob Service client not initialized");
      }

      const containerClient =
        this.blobServiceClient.getContainerClient(containerName);
      await containerClient.delete();

      logger.info("Container deleted", { containerName });
    } catch (error) {
      logger.error("Failed to delete container:", error);
      throw error;
    }
  }

  async generateSasToken({ containerName, blobName, permissions = "r", expiresInMinutes = 60 }) {
    try {
      if (!this.blobServiceClient) {
        throw new Error("Azure Blob Service client not initialized");
      }

      const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
      if (!connectionString) {
        throw new Error("Azure Storage connection string not configured");
      }

      const accountName = process.env.AZURE_STORAGE_ACCOUNT_NAME;
      const accountKey = process.env.AZURE_STORAGE_ACCOUNT_KEY;

      if (!accountName || !accountKey) {
        throw new Error("Azure Storage account name or key not configured");
      }

      const sharedKeyCredential = new StorageSharedKeyCredential(accountName, accountKey);

      const sasOptions = {
        containerName,
        blobName,
        permissions: BlobSASPermissions.parse(permissions),
        startsOn: new Date(),
        expiresOn: new Date(new Date().valueOf() + expiresInMinutes * 60 * 1000),
      };

      const sasToken = generateBlobSASQueryParameters(sasOptions, sharedKeyCredential).toString();

      const blobUrl = `https://${accountName}.blob.core.windows.net/${containerName}/${blobName}`;
      const sasUrl = `${blobUrl}?${sasToken}`;

      logger.info("SAS token generated successfully", {
        containerName,
        blobName,
        permissions,
        expiresInMinutes,
      });

      return {
        sasToken,
        sasUrl,
        blobUrl,
        expiresOn: sasOptions.expiresOn,
        permissions,
      };
    } catch (error) {
      logger.error("Failed to generate SAS token:", error);
      throw error;
    }
  }

  async generateBulkSasTokens({ containerName, blobNames, permissions = "r", expiresInMinutes = 60 }) {
    try {
      if (!Array.isArray(blobNames) || blobNames.length === 0) {
        throw new Error("Blob names array is required and cannot be empty");
      }

      const results = [];
      const errors = [];

      for (const blobName of blobNames) {
        try {
          const sasData = await this.generateSasToken({
            containerName,
            blobName,
            permissions,
            expiresInMinutes,
          });
          results.push({
            blobName,
            ...sasData,
          });
        } catch (error) {
          logger.error(`Failed to generate SAS token for blob ${blobName}:`, error);
          errors.push({
            blobName,
            error: error.message,
          });
        }
      }

      logger.info("Bulk SAS tokens generation completed", {
        containerName,
        totalBlobs: blobNames.length,
        successful: results.length,
        failed: errors.length,
      });

      return {
        results,
        errors,
        summary: {
          total: blobNames.length,
          successful: results.length,
          failed: errors.length,
        },
      };
    } catch (error) {
      logger.error("Failed to generate bulk SAS tokens:", error);
      throw error;
    }
  }
}

module.exports = new AzureBlobService();
