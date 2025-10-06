const express = require("express");
const BravoController = require("../controllers/bravoController");
const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const {
  emailNotificationSchema,
  bulkEmailSchema,
} = require("@leed-ai/validators");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();

router.use(createQuickAuditSetup("notification-service"));

/// ------ This Is optional, we will use event-bus for this ------ ///

// Bravo API Routes
router.use("/bravo", (req, res, next) => {
  // Add Bravo-specific headers
  res.setHeader("X-Bravo-Version", "1.0.0");
  res.setHeader("X-Bravo-Service", "notification-service");
  next();
});

// Health check
router.get("/bravo/health", BravoController.healthCheck);

// Email notifications
router.post(
  "/bravo/email",
  authenticate,
  validate(emailNotificationSchema),
  BravoController.sendEmail
);

router.post(
  "/bravo/email/bulk",
  authenticate,
  validate(bulkEmailSchema),
  BravoController.sendBulkEmails
);

// Notification management
router.get(
  "/bravo/notifications/:notificationId",
  authenticate,
  BravoController.getNotificationStatus
);

router.post(
  "/bravo/notifications/:notificationId/resend",
  authenticate,
  BravoController.resendNotification
);

// Analytics
router.get("/bravo/analytics", authenticate, BravoController.getAnalytics);

// Templates
router.get("/bravo/templates", authenticate, BravoController.getTemplates);

router.post(
  "/bravo/templates/preview",
  authenticate,
  BravoController.previewTemplate
);

// Legacy compatibility routes (redirect to Bravo)
router.post("/api/notifications/email", (req, res, next) => {
  req.url = "/bravo/email";
  next();
});

router.post("/api/notifications/email/bulk", (req, res, next) => {
  req.url = "/bravo/email/bulk";
  next();
});

module.exports = router;
