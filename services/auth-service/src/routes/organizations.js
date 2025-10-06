const express = require("express");
const organizationController = require("../controllers/organizationController");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
  createOrganizationSchema,
  updateOrganizationSchema,
  getOrganizationsSchema,
  deleteOrganizationSchema,
  verifyOrganizationSchema,
  updateSettingsSchema,
  searchOrganizationsSchema,
  organizationStatsSchema,
  updateLimitsSchema,
  bulkOrganizationOperationSchema,
} = require("../schemas/organizationSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();
const multer = require("multer");
const logoController = require("../controllers/logoController");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/webp",
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only images are allowed."), false);
    }
  },
});

router.use(authenticate);

router.post(
  "/",
  rateLimiter(
    "create-organization",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("organizations", "create"),
  validate(createOrganizationSchema),
  organizationController.createOrganization
);

router.get(
  "/",
  rateLimiter(
    "get-organizations",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(getOrganizationsSchema, "query"),
  authorize("organizations", "read"),
  organizationController.getOrganizations
);

router.get(
  "/:organizationId",
  rateLimiter(
    "get-organization",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("organizations", "read"),
  organizationController.getOrganization
);

router.put(
  "/:organizationId",
  rateLimiter(
    "update-organization",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(updateOrganizationSchema),
  authorize("organizations", "update"),
  organizationController.updateOrganization
);

router.post(
  "/:organizationId/logo",
  rateLimiter(
    "upload-logo",
    rateLimits.upload.maxRequests,
    rateLimits.upload.windowMs
  ),
  upload.single("logo"),
  authorize("organizations", "update"),
  logoController.uploadLogo
);

router.get(
  "/:organizationId/logo",
  rateLimiter(
    "get-logo",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("organizations", "read"),
  logoController.getLogo
);

router.delete(
  "/:organizationId/logo",
  rateLimiter(
    "delete-logo",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("organizations", "update"),
  logoController.deleteLogo
);

router.delete(
  "/:organizationId",
  authorize("organizations", "delete"),
  rateLimiter(
    "delete-organization",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(deleteOrganizationSchema),
  organizationController.deleteOrganization
);

router.post(
  "/:organizationId/verify",
  authorize("organizations", "update"),
  rateLimiter(
    "verify-organization",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(verifyOrganizationSchema),
  organizationController.verifyOrganization
);

router.get(
  "/:organizationId/settings",
  organizationController.getOrganizationSettings
);
router.patch(
  "/:organizationId/settings",
  validate(updateSettingsSchema),
  organizationController.updateSettings
);

router.get(
  "/:organizationId/limits",
  organizationController.getOrganizationLimits
);
router.patch(
  "/:organizationId/limits",
  authorize(["admin"]),
  validate(updateLimitsSchema),
  organizationController.updateOrganizationLimits
);

router.get(
  "/:organizationId/stats",
  validate(organizationStatsSchema, "query"),
  organizationController.getOrganizationStats
);

router.get(
  "/stats/global",
  authorize(["admin"]),
  organizationController.getGlobalStats
);

router.get(
  "/search",
  authorize(["admin"]),
  validate(searchOrganizationsSchema, "query"),
  organizationController.searchOrganizations
);

router.get("/user/:userId", organizationController.getUserOrganizations);
router.get("/my-organizations", organizationController.getMyOrganizations);

router.get(
  "/:organizationId/users",
  organizationController.getOrganizationUsers
);
router.get(
  "/:organizationId/teams",
  organizationController.getOrganizationTeams
);
router.get(
  "/:organizationId/projects",
  organizationController.getOrganizationProjects
);

router.get("/:organizationId/billing", organizationController.getBilling);
router.patch("/:organizationId/billing", organizationController.updateBilling);
router.post(
  "/:organizationId/upgrade",
  organizationController.upgradeSubscription
);
router.post(
  "/:organizationId/downgrade",
  organizationController.downgradeSubscription
);

router.get("/:organizationId/usage", organizationController.getUsage);
router.get("/:organizationId/quotas", organizationController.getQuotas);
router.post(
  "/:organizationId/usage/reset",
  authorize(["admin"]),
  organizationController.resetUsage
);

router.post(
  "/bulk-operations",
  authorize(["admin"]),
  validate(bulkOrganizationOperationSchema),
  organizationController.bulkOrganizationOperation
);

router.get(
  "/:organizationId/compliance",
  organizationController.getComplianceStatus
);
router.patch(
  "/:organizationId/compliance",
  organizationController.updateCompliance
);
router.get(
  "/:organizationId/security-score",
  organizationController.getSecurityScore
);

router.post(
  "/:organizationId/backup",
  authorize(["admin"]),
  organizationController.createBackup
);

router.post(
  "/:organizationId/restore",
  authorize(["admin"]),
  organizationController.restoreFromBackup
);

router.get(
  "/:organizationId/export",
  authorize(["admin"]),
  organizationController.exportOrganization
);

router.post(
  "/import",
  authorize(["admin"]),
  organizationController.importOrganization
);

router.get(
  "/:organizationId/activity",
  organizationController.getOrganizationActivity
);
router.get("/:organizationId/audit-logs", organizationController.getAuditLogs);

router.get("/:organizationId/domains", organizationController.getDomains);
router.post("/:organizationId/domains", organizationController.addDomain);
router.delete(
  "/:organizationId/domains/:domainId",
  organizationController.removeDomain
);
router.post(
  "/:organizationId/domains/:domainId/verify",
  organizationController.verifyDomain
);

router.get("/:organizationId/api-keys", organizationController.getApiKeys);
router.post("/:organizationId/api-keys", organizationController.createApiKey);
router.delete(
  "/:organizationId/api-keys/:keyId",
  organizationController.revokeApiKey
);

router.get("/:organizationId/webhooks", organizationController.getWebhooks);
router.post("/:organizationId/webhooks", organizationController.createWebhook);
router.put(
  "/:organizationId/webhooks/:webhookId",
  organizationController.updateWebhook
);
router.delete(
  "/:organizationId/webhooks/:webhookId",
  organizationController.deleteWebhook
);

router.post(
  "/:organizationId/invite-admin",
  organizationController.inviteAdmin
);
router.get(
  "/:organizationId/onboarding-status",
  organizationController.getOnboardingStatus
);
router.post(
  "/:organizationId/complete-onboarding",
  organizationController.completeOnboarding
);

module.exports = router;
