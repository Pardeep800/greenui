const Joi = require("joi");

const projectOwnerSchema = Joi.object({
  name: Joi.string().trim().max(100).required(),
  email: Joi.string().email().trim().lowercase().required(),
  contactNumber: Joi.string().trim().max(20),
  address: Joi.string().trim().max(200).optional(),
  city: Joi.string().trim().max(50).optional(),
  state: Joi.string().trim().max(50).optional(),
  zipCode: Joi.string().trim().max(10).optional(),
});

const timelineSchema = Joi.object({
  startDate: Joi.date(),
  endDate: Joi.date().greater(Joi.ref("startDate")),
  milestones: Joi.array().items(
    Joi.object({
      name: Joi.string().trim().max(100).required(),
      dueDate: Joi.date().required(),
      status: Joi.string()
        .valid("pending", "in_progress", "completed", "overdue")
        .default("pending"),
    })
  ),
});

const metadataSchema = Joi.object({
  grossFloorArea: Joi.number().min(0),
  buildingType: Joi.string().trim().max(100),
  certificationBody: Joi.string().trim().max(100),
  projectValue: Joi.number().min(0),
  sustainabilityGoals: Joi.array().items(Joi.string().trim().max(100)),
});

const createProjectSchema = Joi.object({
  name: Joi.string().trim().max(200).required(),
  description: Joi.string().trim().max(1000),
  latitude: Joi.number().min(-90).max(90).required(),
  longitude: Joi.number().min(-180).max(180).required(),
  version: Joi.string().valid("v4", "v4.1").required(),
  maxStorage: Joi.number().min(0).required().messages({
    "number.min": "Max storage must be a positive number",
  }),
  ratingSystem: Joi.string().trim().max(100),
  unitType: Joi.string().trim().max(100),
  guidelines: Joi.string()
    .valid(
      "LEED_BD_C",
      "LEED_ID_C",
      "LEED_O_M",
      "LEED_ND",
      "LEED_HOMES",
      "LEED_CITIES",
      "LEED_COMMUNITIES",
      "LEED_RESIDENTIAL"
    )
    .required(),
  targetLevel: Joi.string()
    .valid("certified", "silver", "gold", "platinum")
    .required(),
  stage: Joi.string()
    .valid(
      "planning",
      "design",
      "construction",
      "operation",
      "completed",
      "concept",
      "schematic",
      "detailed_design",
      "construction",
      "detailed"
    )
    .required(),
  numberOfBuildings: Joi.number().integer().min(1).required(),
  typology: Joi.string()
    .valid(
      "office",
      "retail",
      "residential",
      "healthcare",
      "education",
      "hospitality",
      "core_and_shell",
      "schools",
      "data_centres",
      "warehouse_and_distribution_centre",
      "industrial",
      "mixed_use",
      "existing_buildings"
    )
    .required(),
  strategy: Joi.string()
    .valid(
      "construction",
      "major_renovation",
      "core_shell",
      "campus",
      "construction",
      "tenant_improvement",
      "individual_project",
      "campus",
      "group",
      "city",
      "community"
    )
    .required(),
  builtUpArea: Joi.number().min(0).required(),
  assignedTeam: Joi.string().optional(),
  projectOwner: projectOwnerSchema.required(),
  leedCertificationEligible: Joi.boolean().required(),
  timeline: timelineSchema,
  state: Joi.number().optional(),
  city: Joi.number().optional(),
  country: Joi.number().optional(),
  metadata: metadataSchema,
});

const updateProjectSchema = Joi.object({
  name: Joi.string().trim().max(200),
  description: Joi.string().trim().max(1000),
  latitude: Joi.number().min(-90).max(90),
  longitude: Joi.number().min(-180).max(180),
  ratingSystem: Joi.string().trim().max(100),
  status: Joi.string().valid(
    "draft",
    "active",
    "on_hold",
    "completed",
    "cancelled",
    "archived"
  ),
  version: Joi.string().valid("v4", "v4.1"),
  maxStorage: Joi.number().min(0).messages({
    "number.min": "Max storage must be a positive number",
  }),
  guidelines: Joi.string().valid(
    "LEED_BD_C",
    "LEED_ID_C",
    "LEED_O_M",
    "LEED_ND",
    "LEED_HOMES",
    "LEED_CITIES"
  ),
  stage: Joi.string().valid(
    "planning",
    "design",
    "schematic",
    "concept",
    "detailed_design",
    "construction",
    "operation",
    "completed"
  ),
  targetLevel: Joi.string().valid("certified", "silver", "gold", "platinum"),
  numberOfBuildings: Joi.number().integer().min(1),
  typology: Joi.string().valid(
    "office",
    "retail",
    "residential",
    "healthcare",
    "education",
    "hospitality",
    "core_and_shell",
    "schools",
    "data_centres",
    "warehouse_and_distribution_centre",
    "industrial",
    "mixed_use"
  ),
  strategy: Joi.string().valid(
    "construction",
    "major_renovation",
    "core_shell",
    "campus",
    "group",
    "city",
    "community",
    "individual_project",

    "tenant_improvement"
  ),
  builtUpArea: Joi.number().min(0),
  assignedTeam: Joi.string(),
  projectOwner: projectOwnerSchema,
  leedCertificationEligible: Joi.boolean(),
  ratingSystem: Joi.string().trim().max(100),
  unitType: Joi.string().trim().max(100),
  status: Joi.string().valid(
    "draft",
    "active",
    "on_hold",
    "completed",
    "cancelled",
    "archived"
  ),
  timeline: timelineSchema,
  state: Joi.number().optional(),
  city: Joi.number().optional(),
  country: Joi.number().optional(),

  metadata: metadataSchema,
  tags: Joi.array().items(Joi.string().trim().max(50)),
});

const getProjectsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(parseInt(process.env.MAX_PAGE_SIZE_PROJECTS) || 100)
    .default(parseInt(process.env.DEFAULT_PAGE_SIZE) || 10),
  status: Joi.string().valid(
    "draft",
    "active",
    "on_hold",
    "completed",
    "cancelled",
    "archived"
  ),
  stage: Joi.string().valid(
    "planning",
    "design",
    "construction",
    "operation",
    "completed"
  ),
  targetLevel: Joi.string().valid("certified", "silver", "gold", "platinum"),

  createdBy: Joi.string(),
  search: Joi.string().trim().max(200),
  sortBy: Joi.string()
    .valid("name", "createdAt", "updatedAt", "status", "stage")
    .default("createdAt"),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
});

const assignUserSchema = Joi.object({
  userId: Joi.string().required(),
  role: Joi.string()
    .valid("project_manager", "consultant", "analyst", "developer", "viewer")
    .required(),
  permissions: Joi.array()
    .items(
      Joi.string().valid(
        "read",
        "write",
        "delete",
        "manage_users",
        "view_reports"
      )
    )
    .default(["read"]),
});

const updateStatusSchema = Joi.object({
  status: Joi.string()
    .valid("draft", "active", "on_hold", "completed", "cancelled", "archived")
    .required(),
  reason: Joi.string().trim().max(500),
});

const addAnalysisSchema = Joi.object({
  score: Joi.number().min(0).max(100).required(),
  recommendations: Joi.array().items(Joi.string().trim().max(500)),
  gapAnalysis: Joi.string().trim().max(2000),
});

const searchProjectsSchema = Joi.object({
  q: Joi.string().trim().min(1).max(200).required(),

  type: Joi.string().valid(
    "office",
    "retail",
    "residential",
    "healthcare",
    "education",
    "hospitality",
    "industrial",
    "mixed_use"
  ),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(parseInt(process.env.MAX_PAGE_SIZE_GENERAL) || 50)
    .default(parseInt(process.env.DEFAULT_PAGE_SIZE) || 10),
});

const bulkOperationSchema = Joi.object({
  operation: Joi.string()
    .valid("updateStatus", "delete", "archive", "restore")
    .required(),
  projectIds: Joi.array().items(Joi.string()).min(1).required(),
  data: Joi.object().when("operation", {
    is: "updateStatus",
    then: Joi.object({
      status: Joi.string()
        .valid(
          "draft",
          "active",
          "on_hold",
          "completed",
          "cancelled",
          "archived"
        )
        .required(),
      reason: Joi.string().trim().max(500),
    }).required(),
    otherwise: Joi.object(),
  }),
});

const projectStatsSchema = Joi.object({
  groupBy: Joi.string()
    .valid("status", "stage", "targetLevel", "typology", "month")
    .default("status"),
  startDate: Joi.date(),
  endDate: Joi.date().greater(Joi.ref("startDate")),
});

// projectStorageSchema moved to document-service

module.exports = {
  createProjectSchema,
  updateProjectSchema,
  getProjectsSchema,
  assignUserSchema,
  updateStatusSchema,
  addAnalysisSchema,
  searchProjectsSchema,
  bulkOperationSchema,
  projectStatsSchema,
};
