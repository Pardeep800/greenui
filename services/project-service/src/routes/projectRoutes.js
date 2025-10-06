const express = require("express");
const projectController = require("../controllers/projectController");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const {
  createProjectSchema,
  updateProjectSchema,
  getProjectsSchema,
  assignUserSchema,
  updateStatusSchema,
  addAnalysisSchema,
  searchProjectsSchema,
  bulkOperationSchema,
  projectStatsSchema,
} = require("../schemas/projectSchemas");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();
router.use(createQuickAuditSetup("project-service"));

router.use(authenticate);

router.post(
  "/create",
  rateLimiter(
    "create-project",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "create"),
  validate(createProjectSchema),
  projectController.createProject
);

router.get(
  "/projects",
  authenticate,
  rateLimiter(
    "get-projects",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  validate(getProjectsSchema, "query"),
  projectController.getProjects
);

router.get(
  "/minimal",
  rateLimiter(
    "get-projects-minimal",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  projectController.getAllProjectsMinimal
);

router.get(
  "/projects/search",
  rateLimiter(
    "search-projects",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  validate(searchProjectsSchema, "query"),
  projectController.searchProjects
);

router.get(
  "/projects/stats",
  rateLimiter(
    "project-stats",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  validate(projectStatsSchema, "query"),
  projectController.getProjectStats
);

router.get(
  "/projects/:projectId",
  rateLimiter(
    "get-project",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  authorize("projects", "read"),
  projectController.getProject
);

router.put(
  "/projects/:projectId",
  authorize("projects", "update"),
  validate(updateProjectSchema),
  projectController.updateProject
);

router.delete(
  "/delete/:projectId",
  authorize("projects", "delete"),
  projectController.deleteProject
);

router.patch(
  "/projects/:projectId/status",
  authorize("projects", "update"),
  validate(updateStatusSchema),
  projectController.updateProjectStatus
);

router.post(
  "/projects/:projectId/users",
  authorize("projects", "update"),
  validate(assignUserSchema),
  projectController.assignUserToProject
);

router.delete(
  "/projects/:projectId/users/:userId",
  authorize("projects", "update"),
  projectController.removeUserFromProject
);

router.get(
  "/projects/:projectId/users",
  authorize("projects", "read"),
  projectController.getProjectUsers
);

router.post(
  "/projects/:projectId/analysis",
  authorize("projects", "update"),
  validate(addAnalysisSchema),
  projectController.addProjectAnalysis
);

router.get(
  "/projects/:projectId/analysis",
  authorize("projects", "read"),
  projectController.getProjectAnalysis
);

router.get(
  "/projects/:projectId/progress",
  authorize("projects", "read"),
  projectController.getProjectProgress
);

router.post(
  "/projects/:projectId/progress/calculate",
  authorize("projects", "update"),
  projectController.calculateProjectProgress
);

router.post(
  "/projects/bulk-operations",
  authorize("projects", "manage"),
  validate(bulkOperationSchema),
  projectController.bulkProjectOperation
);

router.post(
  "/projects/:projectId/archive",
  authorize("projects", "update"),
  projectController.archiveProject
);

router.post(
  "/projects/:projectId/restore",
  authorize("projects", "manage"),
  projectController.restoreProject
);

router.post(
  "/projects/:projectId/duplicate",
  authorize("projects", "create"),
  projectController.duplicateProject
);

router.get(
  "/projects/:projectId/export",
  authorize("projects", "read"),
  projectController.exportProject
);

module.exports = router;
