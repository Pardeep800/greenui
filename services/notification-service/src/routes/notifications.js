const express = require("express");
const notificationController = require("../controllers/notificationController");
const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const {
  sendEmailSchema,
  bulkEmailSchema,
  templateSchema,
  sendDocumentEmailSchema,
} = require("../schemas/notificationsSchema");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

// Rate limits for notification endpoints
const rateLimits = {
  email: { windowMs: 15 * 60 * 1000, max: 100 }, // 100 emails per 15 minutes
  bulk: { windowMs: 60 * 60 * 1000, max: 10 }, // 10 bulk operations per hour
  template: { windowMs: 15 * 60 * 1000, max: 50 }, // 50 template operations per 15 minutes
};

const router = express.Router();

router.use(createQuickAuditSetup("notification-service"));

router.post(
  "/send",
  rateLimiter("send-email", rateLimits.email.max, rateLimits.email.windowMs),
  validate(sendEmailSchema),
  notificationController.sendEmail
);
router.post(
  "/send-document",
  rateLimiter("send-document", rateLimits.email.max, rateLimits.email.windowMs),
  validate(sendDocumentEmailSchema),
  authenticate,
  notificationController.sendDocumentEmail
);
router.post(
  "/send-bulk",
  rateLimiter(
    "send-bulk-emails",
    rateLimits.bulk.max,
    rateLimits.bulk.windowMs
  ),
  validate(bulkEmailSchema),
  notificationController.sendBulkEmails
);

router.use(authenticate);

router.get(
  "/",
  rateLimiter(
    "get-notifications",
    rateLimits.email.max,
    rateLimits.email.windowMs
  ),
  notificationController.getNotifications
);
router.get(
  "/stats",
  rateLimiter(
    "notification-stats",
    rateLimits.email.max,
    rateLimits.email.windowMs
  ),
  notificationController.getStats
);
router.get(
  "/:notificationId",
  rateLimiter(
    "get-notification",
    rateLimits.email.max,
    rateLimits.email.windowMs
  ),
  notificationController.getNotificationById
);
router.post(
  "/:notificationId/resend",
  rateLimiter(
    "resend-notification",
    rateLimits.email.max,
    rateLimits.email.windowMs
  ),
  notificationController.resendNotification
);

router.get("/templates", notificationController.getTemplates);
router.post(
  "/templates",
  validate(templateSchema),
  notificationController.createTemplate
);
router.put(
  "/templates/:templateName",
  validate(templateSchema),
  notificationController.updateTemplate
);
router.post(
  "/templates/:templateName/preview",
  notificationController.previewTemplate
);

router.post(
  "/test-invitation",
  notificationController.testInvitationEmail
);

module.exports = router;
