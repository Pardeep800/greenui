/**
 * Upload Middleware for Config Service
 * Handles multipart file uploads for credit samples
 * Follows the same pattern as document-service and auth-service
 */

const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { ValidationError } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("config-service-upload");

class UploadMiddleware {
  constructor() {
    this.maxFileSize =
      parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024;
    this.allowedTypes = (
      process.env.ALLOWED_FILE_TYPES ||
      "pdf,doc,docx,xlsx,jpg,jpeg,png,txt,csv,xls,xlsm"
    ).split(",");
    this.uploadPath =
      process.env.STORAGE_PATH || path.join(__dirname, "../../uploads/temp");

    this.ensureUploadDirectory();
  }

  ensureUploadDirectory() {
    try {
      const absolutePath = path.resolve(this.uploadPath);
      if (!fs.existsSync(absolutePath)) {
        fs.mkdirSync(absolutePath, { recursive: true });
        logger.info(`Created upload directory: ${absolutePath}`);
      }
    } catch (error) {
      logger.error("Failed to create upload directory:", error);
    }
  }

  getStorage() {
    return multer.diskStorage({
      destination: (req, file, cb) => {
        cb(null, this.uploadPath);
      },
      filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
        const fileExtension = path.extname(file.originalname);
        const fileName = `${file.fieldname}-${uniqueSuffix}${fileExtension}`;
        cb(null, fileName);
      },
    });
  }

  fileFilter(req, file, cb) {
    const fileExtension = path.extname(file.originalname).toLowerCase().substring(1);
    
    if (this.allowedTypes.includes(fileExtension)) {
      cb(null, true);
    } else {
      logger.warn(`File type not allowed: ${fileExtension}`, {
        fileName: file.originalname,
        allowedTypes: this.allowedTypes,
        user: req.user?.email,
      });
      cb(
        new ValidationError(
          `File type "${fileExtension}" not allowed. Allowed types: ${this.allowedTypes.join(", ")}`
        ),
        false
      );
    }
  }

  formatFileSize(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  hasInvalidCharacters(filename) {
    const invalidPatterns = [
      /[<>:"/\\|?*]/,
      /\.\./,
      /^\./,
      /\.$/,
      /^\s+|\s+$/,
    ];

    return invalidPatterns.some((pattern) => pattern.test(filename));
  }

  single(fieldName = "file") {
    const upload = multer({
      storage: this.getStorage(),
      fileFilter: this.fileFilter.bind(this),
      limits: {
        fileSize: this.maxFileSize,
        files: 1,
      },
    });

    return (req, res, next) => {
      upload.single(fieldName)(req, res, (err) => {
        if (err) {
          logger.error("Single file upload error:", err);

          if (err instanceof multer.MulterError) {
            switch (err.code) {
              case "LIMIT_FILE_SIZE":
                return next(
                  new ValidationError(
                    `File size exceeds limit of ${this.formatFileSize(
                      this.maxFileSize
                    )}`
                  )
                );
              case "LIMIT_FILE_COUNT":
                return next(new ValidationError("Too many files"));
              case "LIMIT_UNEXPECTED_FILE":
                return next(
                  new ValidationError(
                    `Unexpected field name. Expected: ${fieldName}`
                  )
                );
              default:
                return next(
                  new ValidationError(`Upload error: ${err.message}`)
                );
            }
          }

          return next(err);
        }

        if (!req.file) {
          return next(new ValidationError("No file uploaded"));
        }

        logger.info("File uploaded successfully", {
          filename: req.file.filename,
          originalName: req.file.originalname,
          size: req.file.size,
          user: req.user?.email,
        });

        next();
      });
    };
  }

  multiple(fieldName = "files", maxCount = 10) {
    const upload = multer({
      storage: this.getStorage(),
      fileFilter: this.fileFilter.bind(this),
      limits: {
        fileSize: this.maxFileSize,
        files: maxCount,
      },
    });

    return (req, res, next) => {
      upload.array(fieldName, maxCount)(req, res, (err) => {
        if (err) {
          logger.error("Multiple files upload error:", err);

          if (err instanceof multer.MulterError) {
            switch (err.code) {
              case "LIMIT_FILE_SIZE":
                return next(
                  new ValidationError(
                    `File size exceeds limit of ${this.formatFileSize(
                      this.maxFileSize
                    )}`
                  )
                );
              case "LIMIT_FILE_COUNT":
                return next(
                  new ValidationError(
                    `Too many files. Maximum allowed: ${maxCount}`
                  )
                );
              case "LIMIT_UNEXPECTED_FILE":
                return next(
                  new ValidationError(
                    `Unexpected field name. Expected: ${fieldName}`
                  )
                );
              default:
                return next(
                  new ValidationError(`Upload error: ${err.message}`)
                );
            }
          }

          return next(err);
        }

        if (!req.files || req.files.length === 0) {
          return next(new ValidationError("No files uploaded"));
        }

        logger.info("Multiple files uploaded successfully", {
          fileCount: req.files.length,
          totalSize: req.files.reduce((sum, file) => sum + file.size, 0),
          user: req.user?.email,
        });

        next();
      });
    };
  }

  memory(fieldName = "file") {
    const upload = multer({
      storage: multer.memoryStorage(),
      fileFilter: this.fileFilter.bind(this),
      limits: {
        fileSize: this.maxFileSize,
        files: 1,
      },
    });

    return (req, res, next) => {
      upload.single(fieldName)(req, res, (err) => {
        if (err) {
          logger.error("Memory file upload error:", err);

          if (err instanceof multer.MulterError) {
            switch (err.code) {
              case "LIMIT_FILE_SIZE":
                return next(
                  new ValidationError(
                    `File size exceeds limit of ${this.formatFileSize(
                      this.maxFileSize
                    )}`
                  )
                );
              case "LIMIT_FILE_COUNT":
                return next(new ValidationError("Too many files"));
              case "LIMIT_UNEXPECTED_FILE":
                return next(
                  new ValidationError(
                    `Unexpected field name. Expected: ${fieldName}`
                  )
                );
              default:
                return next(
                  new ValidationError(`Upload error: ${err.message}`)
                );
            }
          }

          return next(err);
        }

        if (!req.file) {
          return next(new ValidationError("No file uploaded"));
        }

        logger.info("Memory file uploaded successfully", {
          originalName: req.file.originalname,
          size: req.file.size,
          user: req.user?.email,
        });

        next();
      });
    };
  }
}

module.exports = new UploadMiddleware();
