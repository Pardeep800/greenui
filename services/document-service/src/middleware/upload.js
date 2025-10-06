const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { ValidationError } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("document-service-upload");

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

      const parentDir = path.dirname(absolutePath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
        logger.info(`Created parent directory: ${parentDir}`);
      }

      if (!fs.existsSync(absolutePath)) {
        fs.mkdirSync(absolutePath, { recursive: true });
        logger.info(`Created upload directory: ${absolutePath}`);
      }

      this.uploadPath = absolutePath;
    } catch (error) {
      logger.error("Failed to create upload directory:", error);

      const fallbackPath = path.join(require("os").tmpdir(), "leed-ai-uploads");
      try {
        if (!fs.existsSync(fallbackPath)) {
          fs.mkdirSync(fallbackPath, { recursive: true });
          logger.warn(`Using fallback upload directory: ${fallbackPath}`);
          this.uploadPath = fallbackPath;
          return;
        }
      } catch (fallbackError) {
        logger.error("Failed to create fallback directory:", fallbackError);
      }

      throw error;
    }
  }

  getStorage() {
    return multer.diskStorage({
      destination: (req, file, cb) => {
        let destPath = this.uploadPath;

        if (req.body.projectId) {
          destPath = path.join(this.uploadPath, "projects", req.body.projectId);
        } else if (req.user?.id) {
          destPath = path.join(this.uploadPath, "users", req.user.id);
        }

        if (!fs.existsSync(destPath)) {
          fs.mkdirSync(destPath, { recursive: true });
        }

        cb(null, destPath);
      },
      filename: (req, file, cb) => {
        const timestamp = Date.now();
        const randomString = Math.random().toString(36).substring(2, 15);
        const fileExtension = path.extname(file.originalname).toLowerCase();
        const filename = `${timestamp}_${randomString}${fileExtension}`;

        cb(null, filename);
      },
    });
  }

  getMemoryStorage() {
    return multer.memoryStorage();
  }

  fileFilter(req, file, cb) {
    try {
      const fileExtension = path
        .extname(file.originalname)
        .toLowerCase()
        .slice(1);

      if (!this.allowedTypes.includes(fileExtension)) {
        logger.warn(`Rejected file upload - invalid type: ${fileExtension}`, {
          filename: file.originalname,
          user: req.user?.email,
        });
        return cb(
          new ValidationError(
            `File type ${fileExtension} is not allowed. Allowed types: ${this.allowedTypes.join(
              ", "
            )}`
          ),
          false
        );
      }

      const allowedMimeTypes = {
        pdf: ["application/pdf"],
        doc: ["application/msword"],
        docx: [
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ],
        xlsx: [
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ],
        csv: ["text/csv", "application/csv"],
        txt: ["text/plain"],
        jpg: ["image/jpeg"],
        jpeg: ["image/jpeg"],
        png: ["image/png"],
      };

      const expectedMimeTypes = allowedMimeTypes[fileExtension] || [];
      if (
        expectedMimeTypes.length > 0 &&
        !expectedMimeTypes.includes(file.mimetype)
      ) {
        logger.warn(
          `Rejected file upload - MIME type mismatch: ${file.mimetype}`,
          {
            filename: file.originalname,
            expectedTypes: expectedMimeTypes,
          }
        );
        return cb(
          new ValidationError(
            `Invalid file type. Expected ${expectedMimeTypes.join(
              " or "
            )} but got ${file.mimetype}`
          ),
          false
        );
      }

      if (this.hasInvalidCharacters(file.originalname)) {
        logger.warn(
          `Rejected file upload - invalid filename: ${file.originalname}`
        );
        return cb(
          new ValidationError("Filename contains invalid characters"),
          false
        );
      }

      logger.debug(`File upload accepted: ${file.originalname}`, {
        size: file.size,
        type: file.mimetype,
      });

      cb(null, true);
    } catch (error) {
      logger.error("File filter error:", error);
      cb(error, false);
    }
  }

  hasInvalidCharacters(filename) {
    const invalidPatterns = [
      /\.\./,
      /[<>:"/\\|?*]/,
      /[\x00-\x1f]/,
      /^\.+$/,
      /^\s*$/,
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

  optionalMultiple(fieldName = "files", maxCount = 10) {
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
          logger.error("Optional multiple files upload error:", err);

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

        // For optional multiple, we don't require files to be present
        if (!req.files) {
          req.files = [];
        }

        logger.info("Optional multiple files processed successfully", {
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
      storage: this.getMemoryStorage(),
      fileFilter: this.fileFilter.bind(this),
      limits: {
        fileSize: Math.min(this.maxFileSize, 10 * 1024 * 1024),
        files: 1,
      },
    });

    return (req, res, next) => {
      upload.single(fieldName)(req, res, (err) => {
        if (err) {
          logger.error("Memory upload error:", err);

          if (err instanceof multer.MulterError) {
            switch (err.code) {
              case "LIMIT_FILE_SIZE":
                return next(
                  new ValidationError(
                    "File size exceeds memory upload limit of 10MB"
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

        logger.debug("File uploaded to memory", {
          filename: req.file.originalname,
          size: req.file.size,
        });

        next();
      });
    };
  }

  fields(fieldsConfig) {
    const upload = multer({
      storage: this.getStorage(),
      fileFilter: this.fileFilter.bind(this),
      limits: {
        fileSize: this.maxFileSize,
        files: fieldsConfig.reduce((total, field) => total + field.maxCount, 0),
      },
    });

    return (req, res, next) => {
      upload.fields(fieldsConfig)(req, res, (err) => {
        if (err) {
          logger.error("Fields upload error:", err);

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
                return next(new ValidationError("Too many files uploaded"));
              case "LIMIT_UNEXPECTED_FILE":
                return next(new ValidationError("Unexpected file field"));
              default:
                return next(
                  new ValidationError(`Upload error: ${err.message}`)
                );
            }
          }

          return next(err);
        }

        if (req.files) {
          const totalFiles = Object.values(req.files).reduce(
            (total, files) => total + files.length,
            0
          );
          logger.info("Files uploaded successfully", {
            totalFiles,
            fields: Object.keys(req.files),
            user: req.user?.email,
          });
        }

        next();
      });
    };
  }

  cleanup() {
    return (err, req, res, next) => {
      if (err && req.file) {
        fs.unlink(req.file.path, (unlinkErr) => {
          if (unlinkErr) {
            logger.error("Failed to cleanup uploaded file:", unlinkErr);
          } else {
            logger.info(
              "Cleaned up uploaded file after error:",
              req.file.filename
            );
          }
        });
      }

      if (err && req.files) {
        req.files.forEach((file) => {
          fs.unlink(file.path, (unlinkErr) => {
            if (unlinkErr) {
              logger.error("Failed to cleanup uploaded file:", unlinkErr);
            }
          });
        });
      }

      next(err);
    };
  }

  formatFileSize(bytes) {
    const sizes = ["Bytes", "KB", "MB", "GB"];
    if (bytes === 0) return "0 Bytes";
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  }

  getConfig() {
    return {
      maxFileSize: this.maxFileSize,
      maxFileSizeFormatted: this.formatFileSize(this.maxFileSize),
      allowedTypes: this.allowedTypes,
      uploadPath: this.uploadPath,
    };
  }
}

module.exports = new UploadMiddleware();
