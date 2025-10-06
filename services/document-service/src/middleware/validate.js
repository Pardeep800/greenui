const { ValidationError } = require("@leed-ai/errors");
const Document = require("../models/Document");

const validate = (schema, options = {}) => {
  return (req, res, next) => {
    const {
      source = "body",
      abortEarly = false,
      allowUnknown = true,
      stripUnknown = true,
    } = options;

    const dataToValidate = req[source];

    const { error, value } = schema.validate(dataToValidate, {
      abortEarly,
      allowUnknown,
      stripUnknown,
    });

    if (error) {
      const details = error.details.map((detail) => ({
        field: detail.path.join("."),
        message: detail.message,
        type: detail.type,
        value: detail.context?.value,
      }));

      return next(new ValidationError("Validation failed", details));
    }

    req[source] = value;
    next();
  };
};

const validateQuery = (schema, options = {}) => {
  return validate(schema, { ...options, source: "query" });
};

const validateParams = (schema, options = {}) => {
  return validate(schema, { ...options, source: "params" });
};

const validateHeaders = (schema, options = {}) => {
  return validate(schema, { ...options, source: "headers" });
};

const validateFileUpload = (options = {}) => {
  return (req, res, next) => {
    const {
      required = true,
      maxSize = parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 ||
      50 * 1024 * 1024,
      allowedTypes = [
        "pdf",
        "doc",
        "docx",
        "xlsx",
        "xls",
        "xlsm",
        "xlsb",
        "jpg",
        "jpeg",
        "png",
        "txt",
        "csv",
      ],
    } = options;

    if (required && !req.file && (!req.files || req.files.length === 0)) {
      return next(new ValidationError("File is required"));
    }

    if (!req.file && (!req.files || req.files.length === 0)) {
      return next();
    }

    const files = req.files || [req.file];

    for (const file of files) {
      if (!file) continue;

      if (file.size > maxSize) {
        return next(
          new ValidationError(
            `File "${file.originalname
            }" exceeds maximum size of ${formatFileSize(maxSize)}`
          )
        );
      }

      const fileExtension = file.originalname.split(".").pop().toLowerCase();
      if (!allowedTypes.includes(fileExtension)) {
        return next(
          new ValidationError(
            `File type "${fileExtension}" is not allowed. Allowed types: ${allowedTypes.join(
              ", "
            )}`
          )
        );
      }

      if (
        file.originalname.includes("..") ||
        file.originalname.includes("/") ||
        file.originalname.includes("\\")
      ) {
        return next(
          new ValidationError(`Invalid filename: "${file.originalname}"`)
        );
      }
    }

    next();
  };
};

const validateProjectAccess = () => {
  return async (req, res, next) => {
    try {
      const { projectId } = req.body || req.params;
      const userId = req.user?.userId;

      if (!projectId) {
        return next();
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

const validateDocumentAccess = (action = "read") => {
  return async (req, res, next) => {
    try {
      const userId = req.user?.userId;
      const { documentId } = req.params;

      if (!documentId) {
        return next();
      }

      // Validate UUID format instead of ObjectId
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(documentId)) {
        return next(new ValidationError("Invalid document ID format"));
      }

      // Find document by documentId field instead of _id
      const document = await Document.findOne({ documentId });

      if (!document) {
        return next(new ValidationError("Document not found"));
      }

      if (document.status === "deleted") {
        return next(new ValidationError("Document not found"));
      }

      if (document.uploadedBy === userId) {
        return next();
      }

      if (document.access.visibility === "public") {
        return next();
      }

      if (
        document.access.visibility === "private" &&
        document.uploadedBy !== userId
      ) {
        return next(new ValidationError("Access denied: Document is private"));
      }

      if (
        document.access.allowedUsers &&
        document.access.allowedUsers.includes(userId)
      ) {
        return next();
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

const parseFormJsonFields = (fields = ["metadata"]) => {
  return (req, res, next) => {
    try {
      fields.forEach((field) => {
        if (req.body[field] && typeof req.body[field] === "string") {
          try {
            req.body[field] = JSON.parse(req.body[field]);
          } catch (parseError) {
            return next(
              new ValidationError(`Invalid JSON format in field "${field}"`)
            );
          }
        }
      });
      next();
    } catch (error) {
      next(error);
    }
  };
};

function formatFileSize(bytes) {
  const sizes = ["Bytes", "KB", "MB", "GB"];
  if (bytes === 0) return "0 Bytes";
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
}

const validateBody = (schema, options = {}) => {
  return validate(schema, { ...options, source: "body" });
};

module.exports = {
  validate,
  validateQuery,
  validateParams,
  validateHeaders,
  validateFileUpload,
  validateBody,
  validateProjectAccess,
  validateDocumentAccess,
  parseFormJsonFields,
};
