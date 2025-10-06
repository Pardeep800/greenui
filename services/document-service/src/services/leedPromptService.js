const Logger = require("@leed-ai/logger");
const { CustomError } = require("@leed-ai/errors");
const { BlobServiceClient } = require("@azure/storage-blob");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");

const logger = new Logger("leed-prompt-service");

class LEEDPromptService {
  constructor() {
    this.containerName = process.env.LEED_PROMPTS_CONTAINER || "leed-prompts";
    this.initializeAzureClient();
  }

  initializeAzureClient() {
    try {
      const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

      if (!connectionString) {
        throw new CustomError(
          "Azure Storage connection string not configured",
          500
        );
      }

      this.blobServiceClient =
        BlobServiceClient.fromConnectionString(connectionString);
      logger.info("Azure Blob Service client initialized for LEED prompts");
    } catch (error) {
      logger.error("Failed to initialize Azure Blob Service client:", error);
      throw new CustomError("Azure Blob Service initialization failed", 500);
    }
  }

  async createTextFile(content, fileName, userId, categoryCode, creditCode) {
    try {
      const buffer = Buffer.from(content, "utf8");

      const hash = crypto.createHash("sha256").update(buffer).digest("hex");

      const filePath = `${userId}/${categoryCode}/${creditCode}/${fileName}`;

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );

      await containerClient.createIfNotExists({
        metadata: {
          type: "leed-prompts",
          createdAt: new Date().toISOString(),
        },
      });

      const blockBlobClient = containerClient.getBlockBlobClient(filePath);

      await blockBlobClient.upload(buffer, buffer.length, {
        metadata: {
          userId,
          categoryCode,
          creditCode,
          contentType: "text/plain",
          hash,
          uploadedAt: new Date().toISOString(),
        },
      });

      const url = blockBlobClient.url;

      logger.info(`LEED prompt file uploaded successfully: ${filePath}`, {
        userId,
        categoryCode,
        creditCode,
        size: buffer.length,
      });

      return {
        filePath,
        fileName,
        url,
        hash,
        size: buffer.length,
      };
    } catch (error) {
      logger.error("Failed to create and upload text file:", error);
      throw new CustomError(
        `Failed to upload prompt file: ${error.message}`,
        500
      );
    }
  }

  async uploadFile(file, userId, categoryCode, creditCode) {
    try {
      if (!file) {
        throw new CustomError("Invalid file provided", 400);
      }

      let buffer;
      if (file.buffer) {
        buffer = file.buffer;
      } else if (file.path) {
        buffer = fs.readFileSync(file.path);
      } else {
        throw new CustomError("Unable to read file content", 400);
      }

      if (file.mimetype !== "text/plain") {
        throw new CustomError("Only text files are allowed", 400);
      }

      const hash = crypto.createHash("sha256").update(buffer).digest("hex");

      const timestamp = Date.now();
      const fileName = `${path.parse(file.originalname).name}_${timestamp}.txt`;
      const filePath = `${userId}/${categoryCode}/${creditCode}/${fileName}`;

      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );

      await containerClient.createIfNotExists({
        metadata: {
          type: "leed-prompts",
          createdAt: new Date().toISOString(),
        },
      });

      const blockBlobClient = containerClient.getBlockBlobClient(filePath);

      await blockBlobClient.upload(buffer, buffer.length, {
        metadata: {
          userId,
          categoryCode,
          creditCode,
          originalName: file.originalname,
          contentType: file.mimetype,
          hash,
          uploadedAt: new Date().toISOString(),
        },
      });

      const url = blockBlobClient.url;

      if (file.path && fs.existsSync(file.path)) {
        try {
          fs.unlinkSync(file.path);
        } catch (cleanupError) {
          logger.warn("Failed to cleanup temporary file:", cleanupError);
        }
      }

      logger.info(`LEED prompt file uploaded successfully: ${filePath}`, {
        userId,
        categoryCode,
        creditCode,
        originalName: file.originalname,
        size: buffer.length,
      });

      return {
        filePath,
        fileName,
        url,
        hash,
        size: buffer.length,
        originalName: file.originalname,
      };
    } catch (error) {
      logger.error("Failed to upload file:", error);
      throw new CustomError(`Failed to upload file: ${error.message}`, 500);
    }
  }

  async deleteFile(filePath) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      const blockBlobClient = containerClient.getBlockBlobClient(filePath);

      await blockBlobClient.deleteIfExists();

      logger.info(`LEED prompt file deleted successfully: ${filePath}`);
    } catch (error) {
      logger.error("Failed to delete file:", error);
      throw new CustomError(`Failed to delete file: ${error.message}`, 500);
    }
  }

  async getFileContent(filePath) {
    try {
      const containerClient = this.blobServiceClient.getContainerClient(
        this.containerName
      );
      const blockBlobClient = containerClient.getBlockBlobClient(filePath);

      const downloadResponse = await blockBlobClient.download();
      const content = await this.streamToBuffer(
        downloadResponse.readableStreamBody
      );

      return content.toString("utf8");
    } catch (error) {
      logger.error("Failed to get file content:", error);
      throw new CustomError(
        `Failed to retrieve file content: ${error.message}`,
        500
      );
    }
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

  async uploadInputFiles(
    files,
    userId,
    categoryCode,
    creditCode,
    subfolder = "inputs"
  ) {
    try {
      if (!files || files.length === 0) {
        return [];
      }

      const uploadedFiles = [];

      for (const file of files) {
        let buffer;
        if (file.buffer) {
          buffer = file.buffer;
        } else if (file.path) {
          buffer = fs.readFileSync(file.path);
        } else {
          throw new CustomError(
            `Unable to read file content for ${file.originalname}`,
            400
          );
        }

        const hash = crypto.createHash("sha256").update(buffer).digest("hex");

        const timestamp = Date.now();
        const fileName = `${subfolder}_${timestamp}_${file.originalname}`;
        const filePath = `${userId}/${categoryCode}/${creditCode}/${subfolder}/${fileName}`;

        const containerClient = this.blobServiceClient.getContainerClient(
          this.containerName
        );

        await containerClient.createIfNotExists({
          metadata: {
            type: "leed-prompts",
            createdAt: new Date().toISOString(),
          },
        });

        const blockBlobClient = containerClient.getBlockBlobClient(filePath);

        await blockBlobClient.upload(buffer, buffer.length, {
          metadata: {
            userId,
            categoryCode,
            creditCode,
            originalName: file.originalname,
            contentType: file.mimetype,
            hash,
            uploadedAt: new Date().toISOString(),
          },
        });

        const url = blockBlobClient.url;

        if (file.path && fs.existsSync(file.path)) {
          try {
            fs.unlinkSync(file.path);
          } catch (cleanupError) {
            logger.warn("Failed to cleanup temporary file:", cleanupError);
          }
        }

        uploadedFiles.push({
          fileName,
          originalName: file.originalname,
          filePath,
          fileUrl: url,
          mimeType: file.mimetype,
          size: buffer.length,
          uploadedAt: new Date(),
        });

        logger.info(`Input file uploaded successfully: ${filePath}`, {
          userId,
          categoryCode,
          creditCode,
          originalName: file.originalname,
          size: buffer.length,
        });
      }

      return uploadedFiles;
    } catch (error) {
      logger.error("Failed to upload input files:", error);
      throw new CustomError(
        `Failed to upload input files: ${error.message}`,
        500
      );
    }
  }
}

module.exports = LEEDPromptService;
