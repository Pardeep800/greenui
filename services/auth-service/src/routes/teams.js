const express = require("express");
const teamController = require("../controllers/teamController");
const authenticate = require("../middleware/authenticate");
const { authorize } = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
  createTeamSchema,
  updateTeamSchema,
  inviteUserToTeamSchema,
  acceptTeamInvitationSchema,
  updateMemberRoleSchema,
  removeMemberSchema,
  getTeamsSchema,
  deleteTeamSchema,
  deleteSelectedTeamsSchema,
  bulkMemberOperationSchema,
  updateMemberPermissionsSchema,
  searchTeamsSchema,
  joinTeamSchema,
  teamActivitySchema,
} = require("../schemas/teamSchemas");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();

router.use(authenticate);

const { createQuickAuditSetup } = require("@leed-ai/event-bus");

router.use(createQuickAuditSetup("auth-service"));

router.post(
  "/",
  rateLimiter(
    "create-team",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "create"),
  validate(createTeamSchema),
  teamController.createTeam
);

router.get(
  "/all",
  rateLimiter(
    "get-teams",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(getTeamsSchema, "query"),
  authorize("teams", "read"),
  teamController.getTeams
);

router.get(
  "/:teamId",
  rateLimiter(
    "get-team",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "read"),
  teamController.getTeam
);

router.put(
  "/:teamId",
  rateLimiter(
    "update-team",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "update"),
  validate(updateTeamSchema),
  teamController.updateTeam
);

router.delete(
  "/delete-selected",
  rateLimiter(
    "delete-selected-teams",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "delete"),
  validate(deleteSelectedTeamsSchema, "body"),
  teamController.deleteSelectedTeams
);

router.delete(
  "/:teamId",
  rateLimiter(
    "delete-team",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "delete"),
  validate(deleteTeamSchema),
  teamController.deleteTeam
);

router.delete(
  "/delete-by-organization/:organizationId",
  authorize("teams", "delete"),
  teamController.deleteAllTeamsByOrganization
);

router.post(
  "/:teamId/members/invite",
  rateLimiter(
    "invite-team-member",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("teams", "manage"),
  validate(inviteUserToTeamSchema),
  teamController.inviteUser
);

router.post(
  "/:teamId/accept-invitation",
  validate(acceptTeamInvitationSchema),
  authorize("teams", "manage"),
  teamController.acceptInvitation
);

router.delete(
  "/:teamId/members/:memberId",
  authorize("teams", "manage"),
  validate(removeMemberSchema),
  teamController.removeMember
);

router.patch(
  "/:teamId/members/:memberId/role",
  authorize("teams", "manage"),
  validate(updateMemberRoleSchema),
  teamController.updateMemberRole
);

router.patch(
  "/:teamId/members/:memberId/permissions",
  authorize("teams", "manage"),
  validate(updateMemberPermissionsSchema),
  teamController.updateMemberPermissions
);

router.get(
  "/:teamId/members",
  teamController.getTeamMembers,
  authorize("teams", "read")
);
router.get(
  "/:teamId/leads",
  teamController.getTeamLeads,
  authorize("teams", "read")
);
router.get(
  "/:teamId/pending-invitations",
  teamController.getPendingInvitations
);

router.post(
  "/:teamId/members/bulk-operations",
  authorize("teams", "manage"),
  validate(bulkMemberOperationSchema),
  teamController.bulkMemberOperation
);

router.get("/:teamId/stats", teamController.getTeamStats);
router.get(
  "/:teamId/activity",
  validate(teamActivitySchema, "query"),
  teamController.getTeamActivity
);

router.get(
  "/search",
  validate(searchTeamsSchema, "query"),
  authorize("teams", "read"),
  teamController.searchTeams
);

router.post("/:teamId/join", validate(joinTeamSchema), teamController.joinTeam);

router.post("/:teamId/leave", teamController.leaveTeam);

router.get("/user/:userId/teams", teamController.getUserTeams);

router.get("/:teamId/projects", teamController.getTeamProjects);
router.post(
  "/:teamId/projects/:projectId",
  authorize("teams", "manage"),
  teamController.assignTeamToProject
);
router.delete(
  "/:teamId/projects/:projectId",
  authorize("teams", "manage"),
  teamController.removeTeamFromProject
);

router.post(
  "/:teamId/clone",
  authorize("teams", "create"),
  teamController.cloneTeam
);

router.get("/templates", teamController.getTeamTemplates);
router.post(
  "/from-template/:templateId",
  authorize("teams", "create"),
  teamController.createFromTemplate
);

router.get(
  "/:teamId/export",
  authorize("teams", "read"),
  teamController.exportTeam
);

router.post("/import", authorize("teams", "create"), teamController.importTeam);

router.post(
  "/:teamId/archive",
  authorize("teams", "update"),
  teamController.archiveTeam
);
router.post(
  "/:teamId/restore",
  authorize("teams", "update"),
  teamController.restoreTeam
);

module.exports = router;
