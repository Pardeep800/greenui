const express = require("express");
const UserRoleController = require("../controllers/userRoleController");
const validate = require("../middleware/validate");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const {
  assignRoleSchema,
  extendRoleAssignmentSchema,
  revokeRoleAssignmentSchema,
  updateUserRoleSchema,
  bulkAssignRolesSchema,
} = require("../schemas/rbacSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();
const userRoleController = new UserRoleController();

router.use(authenticate);

const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

router.get("/health", (req, res) => {
  res.json({ success: true, service: "auth-user-roles" });
});

router.post(
  "/assign",
  rateLimiter(
    "assign-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "create"),
  validate(assignRoleSchema),
  userRoleController.assignRole
);

router.post(
  "/bulk-assign",
  rateLimiter(
    "bulk-assign-roles",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "create"),
  validate(bulkAssignRolesSchema),
  userRoleController.bulkAssignRoles
);

router.get(
  "/expiring",
  rateLimiter(
    "expiring-roles",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.getExpiringRoleAssignments
);

router.delete(
  "/user/:userId/role/:roleId",
  rateLimiter(
    "remove-user-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "delete"),
  userRoleController.removeRole
);

router.put(
  "/update",
  rateLimiter(
    "update-user-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "update"),
  validate(updateUserRoleSchema),
  userRoleController.updateUserRole
);

router.get(
  "/user-role/:userId",
  rateLimiter(
    "get-user-roles",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.getUserRoles
);

router.get(
  "/user/:userId/permissions",
  rateLimiter(
    "get-user-permissions",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.getUserPermissions
);

router.get(
  "/user/:userId/history",
  rateLimiter(
    "user-role-history",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.getUserRoleHistory
);

router.get(
  "/user/:userId/role/:roleName/check",
  rateLimiter(
    "check-user-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.checkUserRole
);

router.get(
  "/role/:roleId/users",
  rateLimiter(
    "users-with-role",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userRoleController.getUsersWithRole
);

router.put(
  "/assignment/:assignmentId/extend",
  rateLimiter(
    "extend-role-assignment",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "update"),
  validate(extendRoleAssignmentSchema),
  userRoleController.extendRoleAssignment
);

router.put(
  "/assignment/:assignmentId/revoke",
  rateLimiter(
    "revoke-role-assignment",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "update"),
  validate(revokeRoleAssignmentSchema),
  userRoleController.revokeRoleAssignment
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
