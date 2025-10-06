const express = require("express");
const userProfileController = require("../controllers/userProfileController");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const { uploadProfilePhoto } = require("../middleware/upload");
const {
  createProfileSchema,
  updateProfileSchema,
  searchUsersSchema,
  getUsersSchema,
  toggleUserStatusSchema,
  inviteUserSchema,
  acceptInvitationSchema,
  bulkUserOperationSchema,
  deleteSelectedUsersSchema,
} = require("../schemas/userProfileSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();

const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

router.use(authenticate);

router.post(
  "/profiles",
  rateLimiter(
    "create-profile",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(createProfileSchema),
  authorize("users", "create"),
  userProfileController.createProfile
);

router.get(
  "/profiles/:userId",
  rateLimiter(
    "get-profile",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "read"),
  userProfileController.getProfile
);
router.put(
  "/profiles/:userId",
  rateLimiter(
    "update-profile",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  uploadProfilePhoto,
  validate(updateProfileSchema),
  userProfileController.updateProfile
);

router.delete(
  "/profiles/delete-selected",
  rateLimiter(
    "delete-selected-users",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "delete"),
  validate(deleteSelectedUsersSchema, "body"),
  userProfileController.deleteSelectedUsers
);

router.delete(
  "/profiles/:userId",
  rateLimiter(
    "delete-profile",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("users", "delete"),
  userProfileController.deleteProfile
);

router.get(
  "/",
  rateLimiter(
    "get-users",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(getUsersSchema, "query"),
  authorize("users", "read"),
  userProfileController.getUsers
);

router.get(
  "/search",
  rateLimiter(
    "search-users",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(searchUsersSchema, "query"),
  userProfileController.searchUsers
);

router.get(
  "/stats",
  rateLimiter(
    "user-stats",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  userProfileController.getUserStats
);

router.patch(
  "/:userId/status",
  authorize(["admin", "company_admin"]),
  validate(toggleUserStatusSchema),
  userProfileController.toggleUserStatus
);

router.get(
  "/profiles/:userId/completion",
  userProfileController.getProfileCompletion
);

router.post(
  "/invite",
  rateLimiter(
    "invite-user",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize(["admin", "company_admin", "project_manager"]),
  validate(inviteUserSchema),
  userProfileController.inviteUser
);

router.post(
  "/accept-invitation",
  validate(acceptInvitationSchema),
  userProfileController.acceptInvitation
);

router.post(
  "/bulk-operations",
  rateLimiter(
    "bulk-user-operations",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize(["admin", "company_admin"]),
  validate(bulkUserOperationSchema),
  userProfileController.bulkUserOperation
);

router.patch(
  "/:userId/roles",
  authorize(["admin", "company_admin"]),
  userProfileController.updateUserRoles
);

router.patch(
  "/:userId/permissions",
  authorize(["admin", "company_admin"]),
  userProfileController.updateUserPermissions
);

router.get("/:userId/teams", userProfileController.getUserTeams);
router.post(
  "/:userId/teams/:teamId",
  authorize(["admin", "company_admin", "team_lead"]),
  userProfileController.assignUserToTeam
);
router.delete(
  "/:userId/teams/:teamId",
  authorize(["admin", "company_admin", "team_lead"]),
  userProfileController.removeUserFromTeam
);

router.get("/:userId/projects", userProfileController.getUserProjects);
router.post(
  "/:userId/projects/:projectId",
  authorize(["admin", "company_admin", "project_manager"]),
  userProfileController.assignUserToProject
);
router.delete(
  "/:userId/projects/:projectId",
  authorize(["admin", "company_admin", "project_manager"]),
  userProfileController.removeUserFromProject
);

router.get("/:userId/activity", userProfileController.getUserActivity);
router.get("/:userId/login-history", userProfileController.getLoginHistory);

router.get("/:userId/preferences", userProfileController.getUserPreferences);
router.patch(
  "/:userId/preferences",
  userProfileController.updateUserPreferences
);

module.exports = router;
