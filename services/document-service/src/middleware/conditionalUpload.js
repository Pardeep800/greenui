const Logger = require("@leed-ai/logger");
const upload = require("./upload");

const logger = new Logger("document-service-conditional-upload");

/**
 * Returns an Express middleware that conditionally parses multipart/form-data.
 *
 * @param {Array<{ name: string, maxCount: number }>} fieldsConfig - Multer fields configuration.
 * @param {string} [primaryFileField="file"] - Field name considered the primary file; will be assigned to `req.file` if present.
 * @returns {import('express').RequestHandler}
 */
function conditionalUpload(fieldsConfig, primaryFileField = "file") {
  return (req, res, next) => {
    const contentType = req.headers["content-type"] || "";
    const isMultipart = contentType.includes("multipart/form-data");

    logger.debug("conditionalUpload invoked", {
      path: req.path,
      method: req.method,
      isMultipart,
      contentType,
    });

    if (!isMultipart) {
      req.body.$hasFile = false;
      logger.info("Request is not multipart; skipping file parsing", { path: req.path });
      return next();
    }

    logger.info("Parsing multipart request with fields configuration", {
      fields: Array.isArray(fieldsConfig) ? fieldsConfig.map((f) => f.name) : [],
    });

    upload.fields(fieldsConfig)(req, res, (err) => {
      if (err) {
        logger.error("Error while parsing multipart fields", { error: err.message });
        return next(err);
      }

      const hasPrimary = Boolean(
        req.files &&
        req.files[primaryFileField] &&
        Array.isArray(req.files[primaryFileField]) &&
        req.files[primaryFileField][0]
      );

      req.body.$hasFile = hasPrimary;

      if (hasPrimary) {
        req.file = req.files[primaryFileField][0];
        logger.info("Primary file detected and assigned to req.file", {
          primaryFileField,
          filename: req.file.originalname,
          storedAs: req.file.filename,
          size: req.file.size,
        });
      } else {
        logger.info("No primary file present in multipart payload", { primaryFileField });
      }

      return next();
    });
  };
}

module.exports = conditionalUpload;


