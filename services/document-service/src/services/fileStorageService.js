const fs = require("fs").promises;
const path = require("path");
const crypto = require("crypto");
const Logger = require("@leed-ai/logger");
const { generateUUID } = require("@leed-ai/utils");

const logger = new Logger("document-service-storage");

class FileStorageService {
  constructor() {
    this.baseUploadPath =
      process.env.STORAGE_PATH || path.join(__dirname, "../../uploads");
    this.maxFileSize = parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024;
    this.allowedTypes = (
      process.env.ALLOWED_FILE_TYPES || "pdf,doc,docx,xlsx,jpg,jpeg,png,txt,csv"
    ).split(",");

    this.initializeStorage();
  }

  async initializeStorage() {
    try {
      await fs.mkdir(this.baseUploadPath, { recursive: true });

      const subdirs = [
        "documents",
        "temp",
        "processed",
        "thumbnails",
        "archive",
      ];
      for (const subdir of subdirs) {
        await fs.mkdir(path.join(this.baseUploadPath, subdir), {
          recursive: true,
        });
      }

      logger.info(`File storage initialized at ${this.baseUploadPath}`);
    } catch (error) {
      logger.error("Failed to initialize storage:", error);
      throw error;
    }
  }

  async storeFile(file, options = {}) {
    try {
      const {
        category = "general",
        credit = null,
        subFolder = null,
        folderPath = null,
        projectId = null,
        contractorId = null,
        preserveOriginalName = false,
      } = options;

      this.validateFile(file);

      const fileExtension = path.extname(file.originalname).toLowerCase();
      const uniqueId = generateUUID();
      const fileName = preserveOriginalName
        ? `${uniqueId}_${file.originalname}`
        : `${uniqueId}${fileExtension}`;

      const storagePath = this.getStoragePath(
        category,
        credit,
        subFolder,
        folderPath,
        projectId,
        contractorId
      );
      const fullPath = path.join(storagePath, fileName);

      await fs.mkdir(storagePath, { recursive: true });

      if (file.path) {
        await fs.rename(file.path, fullPath);
      } else if (file.buffer) {
        await fs.writeFile(fullPath, file.buffer);
      } else {
        throw new Error("Invalid file object: no path or buffer");
      }

      const fileHash = await this.calculateFileHash(fullPath);

      const stats = await fs.stat(fullPath);

      const fileInfo = {
        filename: fileName,
        originalName: file.originalname,
        path: fullPath,
        relativePath: path.relative(this.baseUploadPath, fullPath),
        url: this.generateFileUrl(path.relative(this.baseUploadPath, fullPath)),
        size: stats.size,
        mimeType: file.mimetype,
        hash: fileHash,
        storedAt: new Date(),
      };

      logger.info(`File stored successfully: ${fileName}`, {
        size: stats.size,
        mimeType: file.mimetype,
        category,
      });

      return fileInfo;
    } catch (error) {
      logger.error("File storage failed:", error);
      throw error;
    }
  }

  async deleteFile(filePath) {
    try {
      const fullPath = path.isAbsolute(filePath)
        ? filePath
        : path.join(this.baseUploadPath, filePath);

      try {
        await fs.access(fullPath);
      } catch {
        logger.warn(`File not found for deletion: ${fullPath}`);
        return false;
      }

      await fs.unlink(fullPath);
      logger.info(`File deleted: ${fullPath}`);
      return true;
    } catch (error) {
      logger.error(`Failed to delete file ${filePath}:`, error);
      throw error;
    }
  }

  async moveToArchive(filePath) {
    try {
      const fullPath = path.isAbsolute(filePath)
        ? filePath
        : path.join(this.baseUploadPath, filePath);
      const fileName = path.basename(fullPath);
      const archivePath = path.join(this.baseUploadPath, "archive", fileName);

      await fs.rename(fullPath, archivePath);

      logger.info(`File archived: ${fileName}`);
      return path.relative(this.baseUploadPath, archivePath);
    } catch (error) {
      logger.error(`Failed to archive file ${filePath}:`, error);
      throw error;
    }
  }

  async createThumbnail(filePath, options = {}) {
    try {
      const { width = 200, height = 200, quality = 80 } = options;
      const fileExtension = path.extname(filePath).toLowerCase();

      if (![".jpg", ".jpeg", ".png"].includes(fileExtension)) {
        return null;
      }

      const sharp = require("sharp");
      const fileName = path.basename(filePath, fileExtension);
      const thumbnailPath = path.join(
        this.baseUploadPath,
        "thumbnails",
        `${fileName}_thumb.jpg`
      );

      await sharp(filePath)
        .resize(width, height, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality })
        .toFile(thumbnailPath);

      logger.info(`Thumbnail created: ${thumbnailPath}`);
      return path.relative(this.baseUploadPath, thumbnailPath);
    } catch (error) {
      logger.error(`Failed to create thumbnail for ${filePath}:`, error);
      return null;
    }
  }

  async getFileInfo(filePath) {
    try {
      const fullPath = path.isAbsolute(filePath)
        ? filePath
        : path.join(this.baseUploadPath, filePath);
      const stats = await fs.stat(fullPath);
      const hash = await this.calculateFileHash(fullPath);

      return {
        path: fullPath,
        size: stats.size,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime,
        hash,
        exists: true,
      };
    } catch (error) {
      logger.error(`Failed to get file info for ${filePath}:`, error);
      return { exists: false };
    }
  }

  async verifyFileIntegrity(filePath, expectedHash) {
    try {
      const actualHash = await this.calculateFileHash(filePath);
      return actualHash === expectedHash;
    } catch (error) {
      logger.error(
        `File integrity verification failed for ${filePath}:`,
        error
      );
      return false;
    }
  }

  async calculateFileHash(filePath) {
    try {
      const fileBuffer = await fs.readFile(filePath);
      return crypto.createHash("sha256").update(fileBuffer).digest("hex");
    } catch (error) {
      logger.error(`Failed to calculate hash for ${filePath}:`, error);
      throw error;
    }
  }

  validateFile(file) {
    if (file.size > this.maxFileSize) {
      throw new Error(
        `File size ${file.size} exceeds maximum allowed size ${this.maxFileSize}`
      );
    }

    const fileExtension = path
      .extname(file.originalname)
      .toLowerCase()
      .slice(1);
    if (!this.allowedTypes.includes(fileExtension)) {
      throw new Error(
        `File type ${fileExtension} is not allowed. Allowed types: ${this.allowedTypes.join(
          ", "
        )}`
      );
    }

    if (!file.originalname || file.originalname.trim() === "") {
      throw new Error("Invalid filename");
    }

    if (
      file.originalname.includes("..") ||
      file.originalname.includes("/") ||
      file.originalname.includes("\\")
    ) {
      throw new Error("Invalid filename: contains illegal characters");
    }

    return true;
  }

  getStoragePath(
    category,
    credit,
    subFolder,
    folderPath,
    projectId,
    contractorId
  ) {
    let storagePath = path.join(this.baseUploadPath, "documents");

    if (projectId) {
      storagePath = path.join(storagePath, "projects", projectId);
    }

    // If folderPath is provided (LEED structure), use it directly
    if (folderPath) {
      storagePath = path.join(storagePath, folderPath);
    } else {
      // Fall back to legacy category structure
      storagePath = path.join(storagePath, category);
    }

    if (contractorId) {
      storagePath = path.join(storagePath, "contractors", contractorId);
    }

    return storagePath;
  }

  generateFileUrl(relativePath) {
    const baseUrl = process.env.BASE_URL || "http://localhost:3004";
    return `${baseUrl}/files/${relativePath.replace(/\\/g, "/")}`;
  }

  async getStorageStats() {
    try {
      const stats = {
        totalFiles: 0,
        totalSize: 0,
        byCategory: {},
        byType: {},
      };

      const calculateDirStats = async (dirPath, category = "root") => {
        try {
          const items = await fs.readdir(dirPath, { withFileTypes: true });

          for (const item of items) {
            const itemPath = path.join(dirPath, item.name);

            if (item.isDirectory()) {
              await calculateDirStats(itemPath, item.name);
            } else if (item.isFile()) {
              const stat = await fs.stat(itemPath);
              const extension = path.extname(item.name).toLowerCase().slice(1);

              stats.totalFiles++;
              stats.totalSize += stat.size;

              if (!stats.byCategory[category]) {
                stats.byCategory[category] = { files: 0, size: 0 };
              }
              stats.byCategory[category].files++;
              stats.byCategory[category].size += stat.size;

              if (!stats.byType[extension]) {
                stats.byType[extension] = { files: 0, size: 0 };
              }
              stats.byType[extension].files++;
              stats.byType[extension].size += stat.size;
            }
          }
        } catch (error) {
          logger.error(`Failed to calculate stats for ${dirPath}:`, error);
        }
      };

      await calculateDirStats(this.baseUploadPath);
      return stats;
    } catch (error) {
      logger.error("Failed to get storage stats:", error);
      throw error;
    }
  }

  async cleanupTempFiles(
    olderThanHours = parseInt(process.env.CLEANUP_INTERVAL_HOURS) || 24
  ) {
    try {
      const tempPath = path.join(this.baseUploadPath, "temp");
      const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);

      const files = await fs.readdir(tempPath);
      let cleanedCount = 0;

      for (const file of files) {
        const filePath = path.join(tempPath, file);
        const stats = await fs.stat(filePath);

        if (stats.mtime < cutoffTime) {
          await fs.unlink(filePath);
          cleanedCount++;
        }
      }

      logger.info(`Cleanup completed: ${cleanedCount} temporary files removed`);
      return cleanedCount;
    } catch (error) {
      logger.error("Temp file cleanup failed:", error);
      throw error;
    }
  }

  formatFileSize(bytes) {
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    if (bytes === 0) return "0 Bytes";
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  }
}

module.exports = new FileStorageService();
