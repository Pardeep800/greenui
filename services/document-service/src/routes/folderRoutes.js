const express = require("express");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const {
  createFolderStructure,
  getFolderStructure,
  deleteFolderStructure,
} = require("../controllers/folderController");

const router = express.Router();

router.use(createQuickAuditSetup("document-service"));

router.post(
  "/",
  rateLimiter(
    "folder-create",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  createFolderStructure
);

router.get(
  "/:containerId",
  rateLimiter(
    "folder-get",
    rateLimits.user.maxRequests,
    rateLimits.user.windowMs
  ),
  getFolderStructure
);

router.delete(
  "/:containerId",
  rateLimiter(
    "folder-delete",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  deleteFolderStructure
);

module.exports = router;
