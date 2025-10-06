const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const Logger = require("@leed-ai/logger");

const logger = new Logger("validate-middleware");

const validate = (schema, property = "body") => {
  return (req, res, next) => {
    try {
      const data = req[property];

      if (!data && property === "body" && req.method !== "GET") {
        throw new CustomError(
          "Request body is required",
          400,
          ErrorCodes.VALIDATION_ERROR
        );
      }

      const { error, value } = schema.validate(data, {
        abortEarly: false,
        allowUnknown: false,
        stripUnknown: true,
      });

      if (error) {
        const validationErrors = error.details.map((detail) => ({
          field: detail.path.join("."),
          message: detail.message,
          value: detail.context?.value,
        }));

        logger.warn("Validation failed", {
          property,
          errors: validationErrors,
          originalData: data,
        });

        throw new CustomError(
          "Validation failed",
          400,
          ErrorCodes.VALIDATION_ERROR,
          {
            validationErrors,
            property,
          }
        );
      }

      req[property] = value;

      logger.debug(`Validation successful for ${property}`, {
        property,
        validated: true,
      });

      next();
    } catch (error) {
      logger.error("Validation middleware error:", error);

      if (error instanceof CustomError) {
        return res.status(error.statusCode).json({
          success: false,
          error: {
            message: error.message,
            code: error.code,
            details: error.details,
          },
        });
      }

      return res.status(500).json({
        success: false,
        error: {
          message: "Validation processing failed",
          code: ErrorCodes.INTERNAL_SERVER_ERROR,
        },
      });
    }
  };
};

module.exports = validate;
