const express = require("express");
const path = require("path");
const fs = require("fs");
const { optionalAuth } = require("../middleware/authenticate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const Document = require("../models/Document");
const Logger = require("@leed-ai/logger");
const { NotFoundError, AuthorizationError } = require("@leed-ai/errors");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();
const logger = new Logger("document-service-files");

router.use(createQuickAuditSetup("document-service"));

router.get(
  "/*",
  rateLimiter(
    "file-serve",
    rateLimits.download.maxRequests,
    rateLimits.download.windowMs
  ),
  optionalAuth,
  async (req, res, next) => {
    try {
      const requestedPath = req.params[0];
      const uploadPath =
        process.env.STORAGE_PATH || path.join(__dirname, "../../uploads");
      const filePath = path.join(uploadPath, requestedPath);

      const normalizedPath = path.normalize(filePath);
      if (!normalizedPath.startsWith(uploadPath)) {
        logger.warn(`Path traversal attempt detected: ${requestedPath}`, {
          ip: req.ip,
          userAgent: req.get("User-Agent"),
        });
        throw new AuthorizationError("Access denied");
      }

      if (!fs.existsSync(filePath)) {
        throw new NotFoundError("File not found");
      }

      if (
        requestedPath.includes("/thumbnails/") ||
        requestedPath.includes("/processed/") ||
        requestedPath.includes("/temp/")
      ) {
        logger.debug(`Serving file: ${requestedPath}`);
        return res.sendFile(filePath);
      }

      try {
        const filename = path.basename(filePath);
        const document = await Document.findOne({
          $or: [{ filename: filename }, { path: filePath }],
          isActive: true,
        });

        if (!document) {
          logger.warn(`Document not found in database for file: ${filename}`);
          throw new NotFoundError("Document not found");
        }

        if (!hasFileAccess(document, req.user)) {
          logger.warn(`Unauthorized file access attempt: ${filename}`, {
            user: req.user?.email,
            ip: req.ip,
          });
          throw new AuthorizationError("Access denied to this file");
        }

        if (req.user) {
          await document.addAuditEntry(
            "file_accessed",
            req.user._id,
            "File served via URL",
            req.ip
          );
        }

        const stats = fs.statSync(filePath);
        const mimeType = document.mimeType || getMimeType(filePath);

        res.setHeader("Content-Type", mimeType);
        res.setHeader("Content-Length", stats.size);
        res.setHeader("Cache-Control", "private, max-age=3600");
        res.setHeader("Last-Modified", stats.mtime.toUTCString());

        const ifModifiedSince = req.get("If-Modified-Since");
        if (ifModifiedSince && new Date(ifModifiedSince) >= stats.mtime) {
          return res.status(304).end();
        }

        logger.info(`Serving file: ${filename}`, {
          user: req.user?.email,
          size: stats.size,
          mimeType,
        });

        res.sendFile(filePath);
      } catch (dbError) {
        logger.error(
          `Database error while checking file access: ${dbError.message}`
        );

        throw new AuthorizationError("Access denied");
      }
    } catch (error) {
      next(error);
    }
  }
);

function hasFileAccess(document, user) {
  if (!document) return false;

  if (document.access.visibility === "public") {
    return true;
  }

  if (!user) return false;

  if (document.uploadedBy.toString() === user._id.toString()) {
    return true;
  }

  if (
    document.access.allowedUsers &&
    document.access.allowedUsers.includes(user._id)
  ) {
    return true;
  }

  return false;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx":
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
  };

  return mimeTypes[ext] || "application/octet-stream";
}

module.exports = router;
