const { ValidationError } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("validate-middleware");

const validate = (schema, property = "body") => {
  return (req, res, next) => {
    try {
      const dataToValidate = req[property];

      if (!schema || typeof schema.validate !== "function") {
        throw new Error(
          `Invalid schema provided. Schema must be a Joi schema object.`
        );
      }

      if (!dataToValidate) {
        throw new ValidationError(`No ${property} data provided`);
      }

      const { error, value } = schema.validate(dataToValidate, {
        abortEarly: false,
        allowUnknown: false,
        stripUnknown: true,
      });

      if (error) {
        const errorDetails = error.details.map((detail) => ({
          field: detail.path.join("."),
          message: detail.message,
          value: detail.context?.value,
        }));

        logger.warn("Validation failed", {
          property,
          errors: errorDetails,
          originalData: dataToValidate,
        });

        throw new ValidationError("Validation failed", errorDetails);
      }

      req[property] = value;

      logger.debug("Validation successful", {
        property,
        validatedFields: Object.keys(value),
      });

      next();
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({
          success: false,
          error: {
            message: error.message,
            code: "VALIDATION_ERROR",
            details: error.details || [],
          },
        });
      }

      logger.error("Validation middleware error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Internal validation error",
          code: "VALIDATION_INTERNAL_ERROR",
        },
      });
    }
  };
};

const validateBody = (schema) => validate(schema, "body");

const validateQuery = (schema) => validate(schema, "query");

const validateParams = (schema) => validate(schema, "params");

const customValidate = (
  validationFn,
  errorMessage = "Custom validation failed"
) => {
  return (req, res, next) => {
    try {
      const isValid = validationFn(req);

      if (!isValid) {
        throw new ValidationError(errorMessage);
      }

      next();
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({
          success: false,
          error: {
            message: error.message,
            code: "CUSTOM_VALIDATION_ERROR",
          },
        });
      }

      logger.error("Custom validation error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Internal validation error",
          code: "VALIDATION_INTERNAL_ERROR",
        },
      });
    }
  };
};

const conditionalValidate = (condition, schema, property = "body") => {
  return (req, res, next) => {
    if (condition(req)) {
      return validate(schema, property)(req, res, next);
    }
    next();
  };
};

const multiValidate = (schemas) => {
  return (req, res, next) => {
    const errors = [];

    for (const { schema, property = "body", required = true } of schemas) {
      try {
        const dataToValidate = req[property];

        if (!dataToValidate && required) {
          errors.push({
            property,
            message: `${property} is required`,
          });
          continue;
        }

        if (!dataToValidate && !required) {
          continue;
        }

        const { error, value } = schema.validate(dataToValidate, {
          abortEarly: false,
          allowUnknown: false,
          stripUnknown: true,
        });

        if (error) {
          const errorDetails = error.details.map((detail) => ({
            property,
            field: detail.path.join("."),
            message: detail.message,
            value: detail.context?.value,
          }));
          errors.push(...errorDetails);
        } else {
          req[property] = value;
        }
      } catch (err) {
        errors.push({
          property,
          message: `Validation error for ${property}`,
          error: err.message,
        });
      }
    }

    if (errors.length > 0) {
      logger.warn("Multi-validation failed", { errors });

      return res.status(400).json({
        success: false,
        error: {
          message: "Multi-validation failed",
          code: "MULTI_VALIDATION_ERROR",
          details: errors,
        },
      });
    }

    next();
  };
};

const sanitize = (sanitizeFn, property = "body") => {
  return (req, res, next) => {
    try {
      if (req[property]) {
        req[property] = sanitizeFn(req[property]);
      }
      next();
    } catch (error) {
      logger.error("Sanitization error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "Input sanitization failed",
          code: "SANITIZATION_ERROR",
        },
      });
    }
  };
};

const validateFileUpload = (options = {}) => {
  const {
    maxSize = (process.env.MAX_FILE_SIZE || 50) * 1024 * 1024,
    allowedTypes = ["image/jpeg", "image/png", "application/pdf"],
    maxFiles = 1,
    required = false,
  } = options;

  return (req, res, next) => {
    try {
      const files = req.files || [];

      if (required && files.length === 0) {
        throw new ValidationError("File upload is required");
      }

      if (files.length > maxFiles) {
        throw new ValidationError(`Maximum ${maxFiles} files allowed`);
      }

      for (const file of files) {
        if (file.size > maxSize) {
          throw new ValidationError(
            `File size exceeds limit of ${Math.round(maxSize / 1024 / 1024)}MB`
          );
        }

        if (!allowedTypes.includes(file.mimetype)) {
          throw new ValidationError(
            `File type ${file.mimetype} not allowed. Allowed types: ${allowedTypes.join(", ")}`
          );
        }
      }

      next();
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({
          success: false,
          error: {
            message: error.message,
            code: "FILE_VALIDATION_ERROR",
          },
        });
      }

      logger.error("File validation error:", error);
      return res.status(500).json({
        success: false,
        error: {
          message: "File validation failed",
          code: "FILE_VALIDATION_INTERNAL_ERROR",
        },
      });
    }
  };
};

module.exports = validate;
module.exports.validateBody = validateBody;
module.exports.validateQuery = validateQuery;
module.exports.validateParams = validateParams;
module.exports.customValidate = customValidate;
module.exports.conditionalValidate = conditionalValidate;
module.exports.multiValidate = multiValidate;
module.exports.sanitize = sanitize;
module.exports.validateFileUpload = validateFileUpload;
