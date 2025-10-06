const express = require("express");
const CheckController = require("../controllers/checkController");
const validate = require("../middleware/validate");

const {
  checkPermissionSchema,
  checkMultiplePermissionsSchema,
  checkRoleSchema,
  validateContextSchema,
} = require("../schemas/rbacSchemas");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();
const checkController = new CheckController();

router.use(createQuickAuditSetup("auth-service"));

router.get("/health", (req, res) => {
  res.json({ success: true, service: "auth-check" });
});

router.get("/system/health", checkController.healthCheck);

router.use(authenticate);

router.post(
  "/permission",
  rateLimiter(
    "check-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  validate(checkPermissionSchema),
  checkController.checkPermission
);

router.post(
  "/permissions",
  rateLimiter(
    "check-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  validate(checkMultiplePermissionsSchema),
  checkController.checkMultiplePermissions
);

router.post(
  "/role",
  rateLimiter(
    "check-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  validate(checkRoleSchema),
  checkController.checkRole
);

router.post(
  "/context",
  rateLimiter(
    "validate-context",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  validate(validateContextSchema),
  checkController.validateContext
);

router.get(
  "/user/:userId/permissions",
  rateLimiter(
    "user-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  checkController.getUserEffectivePermissions
);

router.delete(
  "/user/:userId/cache",
  rateLimiter(
    "clear-cache",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "admin"),
  checkController.clearUserCache
);

router.get(
  "/user/:userId/can/:resource/:action",
  rateLimiter(
    "quick-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  checkController.quickPermissionCheck
);

router.get(
  "/user/:userId/matrix",
  rateLimiter(
    "permission-matrix",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("rbac", "check"),
  checkController.getPermissionMatrix
);

router.use((error, req, res, next) => {
  if (error.name === "CastError" && error.path === "_id") {
    return res.status(400).json({
      success: false,
      error: {
        message: "Invalid ID format",
        code: "INVALID_ID",
      },
    });
  }
  next(error);
});

module.exports = router;
