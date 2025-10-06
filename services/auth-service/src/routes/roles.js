const express = require("express");
const RoleController = require("../controllers/roleController");
const validate = require("../middleware/validate");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const {
  createRoleSchema,
  updateRoleSchema,
  addPermissionSchema,
  cloneRoleSchema,
  deleteSelectedRolesSchema,
} = require("../schemas/rbacSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();
const roleController = new RoleController();

router.use(authenticate);

const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

router.get(
  "/",
  rateLimiter(
    "get-roles",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "read"),
  roleController.getRoles
);

router.post(
  "/",
  rateLimiter(
    "create-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "create"),
  validate(createRoleSchema),
  roleController.createRole
);

router.get(
  "/hierarchy",
  rateLimiter(
    "role-hierarchy",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "read"),
  roleController.getRoleHierarchy
);

router.get(
  "/:roleId",
  rateLimiter(
    "get-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "read"),
  roleController.getRoleById
);

router.put(
  "/:roleId",
  rateLimiter(
    "update-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "update"),
  validate(updateRoleSchema),
  roleController.updateRole
);

router.delete(
  "/delete-selected",
  rateLimiter(
    "delete-selected-roles",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "delete"),
  validate(deleteSelectedRolesSchema, "body"),
  roleController.deleteSelectedRoles
);

router.delete(
  "/:roleId",
  rateLimiter(
    "delete-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "delete"),
  roleController.deleteRole
);

router.post(
  "/:roleId/permissions",
  rateLimiter(
    "add-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "update"),
  validate(addPermissionSchema),
  roleController.addPermission
);

router.delete(
  "/:roleId/permissions/:permissionId",
  rateLimiter(
    "remove-permission",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "update"),
  roleController.removePermission
);

router.get(
  "/:roleId/permissions",
  rateLimiter(
    "role-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "read"),
  roleController.getRolePermissions
);

router.post(
  "/:roleId/clone",
  rateLimiter(
    "clone-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("roles", "create"),
  validate(cloneRoleSchema),
  roleController.cloneRole
);

router.use((error, req, res, next) => {
  if (error.name === "CastError" && error.path === "_id") {
    return res.status(400).json({
      success: false,
      error: {
        message: "Invalid role ID format",
        code: "INVALID_ID",
      },
    });
  }
  next(error);
});

module.exports = router;
