const express = require("express");
const PermissionController = require("../controllers/permissionController");
const validate = require("../middleware/validate");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const {
  createPermissionSchema,
  updatePermissionSchema,
  bulkCreatePermissionsSchema,
} = require("../schemas/rbacSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();
const permissionController = new PermissionController();

router.use(authenticate);

const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

router.get("/health", (req, res) => {
  res.json({ success: true, service: "auth-permissions" });
});

router.get(
  "/",
  rateLimiter(
    "get-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getPermissions
);

router.get(
  "/dropdown",
  rateLimiter(
    "permissions-dropdown",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getPermissionsDropdown
);

router.post(
  "/",
  rateLimiter(
    "create-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "create"),
  validate(createPermissionSchema),
  permissionController.createPermission
);

router.post(
  "/bulk",
  rateLimiter(
    "bulk-create-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "create"),
  validate(bulkCreatePermissionsSchema),
  permissionController.bulkCreatePermissions
);

router.get(
  "/categories",
  rateLimiter(
    "get-categories",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getCategories
);

router.get(
  "/resources",
  rateLimiter(
    "get-resources",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getResources
);

router.get(
  "/search",
  rateLimiter(
    "search-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.searchPermissions
);

router.get(
  "/category/:category",
  rateLimiter(
    "permissions-by-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getPermissionsByCategory
);

router.get(
  "/resource/:resource",
  rateLimiter(
    "permissions-by-resource",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getPermissionsByResource
);

router.get(
  "/:permissionId",
  rateLimiter(
    "get-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "read"),
  permissionController.getPermissionById
);

router.put(
  "/:permissionId",
  rateLimiter(
    "update-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "update"),
  validate(updatePermissionSchema),
  permissionController.updatePermission
);

router.delete(
  "/:permissionId",
  rateLimiter(
    "delete-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("permissions", "delete"),
  permissionController.deletePermission
);

router.delete(
  "/delete/all",
  rateLimiter(
    "delete-permission-all",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  // authorize("permissions", "delete"),
  permissionController.deleteAllPermissions
);

router.use((error, req, res, next) => {
  if (error.name === "CastError" && error.path === "_id") {
    return res.status(400).json({
      success: false,
      error: {
        message: "Invalid permission ID format",
        code: "INVALID_ID",
      },
    });
  }
  next(error);
});

module.exports = router;
