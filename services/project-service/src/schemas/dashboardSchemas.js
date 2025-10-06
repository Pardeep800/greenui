const Joi = require("joi");

const getDashboardStatsSchema = Joi.object({
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().greater(Joi.ref("startDate")),
  includeActivities: Joi.boolean().default(true),
  activitiesLimit: Joi.number().integer().min(1).max(20).default(10),
});

const getDashboardProjectsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(parseInt(process.env.MAX_PAGE_SIZE_PROJECTS) || 100)
    .default(parseInt(process.env.DEFAULT_PAGE_SIZE) || 10),

  search: Joi.string().trim().min(1).max(200),

  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().greater(Joi.ref("startDate")),

  status: Joi.array().items(
    Joi.string().valid(
      "draft",
      "active",
      "on_hold",
      "completed",
      "cancelled",
      "archived"
    )
  ),
  stage: Joi.array().items(
    Joi.string().valid(
      "pre_concept",
      "concept",
      "detailed",
      "schematic",
      "construction",
      "post_construction"
    )
  ),
  guideline: Joi.array().items(
    Joi.string().valid("BD+C", "ID+C", "O+M", "ND", "Homes", "Cities")
  ),
  targetLevel: Joi.array().items(
    Joi.string().valid("certified", "silver", "gold", "platinum")
  ),

  sortBy: Joi.string()
    .valid(
      "name",
      "updatedAt",
      "createdAt",
      "stage",
      "completionPercentage",
      "status"
    )
    .default("updatedAt"),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
});

module.exports = {
  getDashboardStatsSchema,
  getDashboardProjectsSchema,
};
