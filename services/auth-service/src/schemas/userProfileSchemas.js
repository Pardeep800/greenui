const Joi = require("joi");

const createProfileSchema = Joi.object({
  email: Joi.string().email().required().messages({
    "string.email": "Please provide a valid email address",
    "any.required": "Email is required",
  }),

  fullName: Joi.string().min(1).max(100).required().trim().messages({
    "string.min": "Full name must be at least 1 character",
    "string.max": "Full name cannot exceed 100 characters",
    "any.required": "Full name is required",
  }),

  jobTitle: Joi.string().max(100).trim().optional(),

  department: Joi.string().max(100).trim().optional(),

  phoneNumber: Joi.string().max(20).trim().optional(),

  countryCode: Joi.string().max(10).trim().optional(),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .default("freemium"),

  organizationName: Joi.string().max(100).trim().optional(),

  roles: Joi.string()
    .valid(
      "company_admin",
      "consultant",
      "developer",
      "team_member",
      "project_manager",
      "viewer",
      "admin",
      "team_lead",
      "default_user"
    )
    .default("default_user")
    .messages({
      "any.only": "Invalid role provided",
      "any.required": "Role is required",
    }),

  permissions: Joi.array()
    .items(
      Joi.string().valid(
        "manage_company_profile",
        "manage_company_roles",
        "manage_teams",
        "invite_users",
        "manage_company_users",
        "manage_project",
        "upload_documents",
        "view_reports",
        "api_access",
        "view_analytics",
        "manage_billing"
      )
    )
    .default([]),

  isCompanyAdmin: Joi.boolean().default(false),

  address: Joi.object({
    street: Joi.string().optional(),
    city: Joi.string().optional(),
    state: Joi.string().optional(),
    country: Joi.string().optional(),
    zipCode: Joi.string().optional(),
  }).optional(),

  timezone: Joi.string().default("UTC"),

  language: Joi.string().default("en"),

  createdBy: Joi.string().optional(),
}).options({ stripUnknown: true });

const updateProfileSchema = Joi.object({
  fullName: Joi.string().min(1).max(100).trim().optional().messages({
    "string.min": "Full name must be at least 1 character",
    "string.max": "Full name cannot exceed 100 characters",
  }),

  jobTitle: Joi.string().max(100).trim().optional(),

  department: Joi.string().max(100).trim().optional(),

  phoneNumber: Joi.string().max(20).trim().optional(),

  avatar: Joi.string().uri().optional(),

  country: Joi.string().max(100).trim().optional().messages({
    "string.max": "Country cannot exceed 100 characters",
  }),

  city: Joi.string().max(100).trim().optional().messages({
    "string.max": "City cannot exceed 100 characters",
  }),

  state: Joi.string().max(100).trim().optional().messages({
    "string.max": "State cannot exceed 100 characters",
  }),

  gender: Joi.string()
    .valid("male", "female", "other", "prefer_not_to_say")
    .optional()
    .messages({
      "any.only":
        "Gender must be one of: male, female, other, prefer_not_to_say",
    }),

  address: Joi.object({
    street: Joi.string().optional(),
    city: Joi.string().optional(),
    state: Joi.string().optional(),
    country: Joi.string().optional(),
    zipCode: Joi.string().optional(),
  }).optional(),

  timezone: Joi.string().optional(),

  language: Joi.string().optional(),

  preferences: Joi.object({
    notifications: Joi.object({
      email: Joi.boolean().optional(),
      push: Joi.boolean().optional(),
      sms: Joi.boolean().optional(),
    }).optional(),
    theme: Joi.string().valid("light", "dark", "auto").optional(),
    dashboard: Joi.object({
      layout: Joi.string().optional(),
      widgets: Joi.array().items(Joi.string()).optional(),
    }).optional(),
  }).optional(),

  roles: Joi.array()
    .items(
      Joi.string().valid(
        "company_admin",
        "consultant",
        "developer",
        "team_member",
        "project_manager",
        "viewer",
        "admin",
        "team_lead"
      )
    )
    .optional(),

  permissions: Joi.array()
    .items(
      Joi.string().valid(
        "manage_company_profile",
        "manage_company_roles",
        "manage_teams",
        "invite_users",
        "manage_company_users",
        "manage_project",
        "upload_documents",
        "view_reports",
        "api_access",
        "view_analytics",
        "manage_billing"
      )
    )
    .optional(),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .optional(),

  isActive: Joi.boolean().optional(),
})
  .min(1)
  .options({ stripUnknown: true });

const searchUsersSchema = Joi.object({
  q: Joi.string().min(1).required().messages({
    "string.min": "Search query must be at least 1 character",
    "any.required": "Search query is required",
  }),

  limit: Joi.number().integer().min(1).max(50).default(10),

  organizationId: Joi.string().optional(),

  department: Joi.string().optional(),

  isActive: Joi.boolean().optional(),
});

const getUsersSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),

  limit: Joi.number().integer().min(1).max(100).default(10),

  search: Joi.string().min(1).optional(),

  organizationId: Joi.string().optional(),

  department: Joi.string().optional(),

  isActive: Joi.boolean().optional(),

  role: Joi.string()
    .valid(
      "company_admin",
      "consultant",
      "developer",
      "team_member",
      "project_manager",
      "viewer",
      "admin",
      "team_lead"
    )
    .optional(),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .optional(),
});

const toggleUserStatusSchema = Joi.object({
  isActive: Joi.boolean().required().messages({
    "any.required": "isActive field is required",
  }),

  reason: Joi.string().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters",
  }),
});

const inviteUserSchema = Joi.object({
  email: Joi.string().email().required().messages({
    "string.email": "Please provide a valid email address",
    "any.required": "Email is required",
  }),

  fullName: Joi.string().min(1).max(100).required().trim().messages({
    "string.min": "Full name must be at least 1 character",
    "string.max": "Full name cannot exceed 100 characters",
    "any.required": "Full name is required",
  }),

  jobTitle: Joi.string().max(100).trim().optional(),

  department: Joi.string().max(100).trim().optional(),

  role: Joi.string()
    .valid(
      "consultant",
      "developer",
      "team_member",
      "project_manager",
      "viewer"
    )
    .default("team_member"),

  teamIds: Joi.array().items(Joi.string()).optional(),

  message: Joi.string().max(500).optional(),
}).options({ stripUnknown: true });

const acceptInvitationSchema = Joi.object({
  token: Joi.string().required().messages({
    "any.required": "Invitation token is required",
  }),

  password: Joi.string()
    .min(8)
    .required()
    .pattern(new RegExp("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)"))
    .messages({
      "string.min": "Password must be at least 8 characters long",
      "string.pattern.base":
        "Password must contain at least one lowercase letter, one uppercase letter, and one number",
      "any.required": "Password is required",
    }),

  fullName: Joi.string().min(1).max(100).trim().optional(),

  jobTitle: Joi.string().max(100).trim().optional(),

  department: Joi.string().max(100).trim().optional(),

  phoneNumber: Joi.string().max(20).trim().optional(),
}).options({ stripUnknown: true });

const bulkUserOperationSchema = Joi.object({
  userIds: Joi.array().items(Joi.string()).min(1).max(100).required().messages({
    "array.min": "At least one user ID is required",
    "array.max": "Cannot process more than 100 users at once",
    "any.required": "User IDs are required",
  }),

  operation: Joi.string()
    .valid(
      "activate",
      "deactivate",
      "delete",
      "assign_role",
      "remove_role",
      "assign_team",
      "remove_team"
    )
    .required()
    .messages({
      "any.required": "Operation is required",
      "any.only": "Invalid operation",
    }),

  role: Joi.string()
    .valid(
      "company_admin",
      "consultant",
      "developer",
      "team_member",
      "project_manager",
      "viewer"
    )
    .when("operation", {
      is: Joi.string().valid("assign_role", "remove_role"),
      then: Joi.required(),
      otherwise: Joi.optional(),
    }),

  teamId: Joi.string().when("operation", {
    is: Joi.string().valid("assign_team", "remove_team"),
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),

  reason: Joi.string().max(500).optional(),
}).options({ stripUnknown: true });

const deleteSelectedUsersSchema = Joi.object({
  userIds: Joi.array()
    .items(Joi.string().uuid())
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one user ID is required",
      "array.max": "Cannot delete more than 50 users at once",
      "any.required": "User IDs are required",
    }),
});

module.exports = {
  createProfileSchema,
  updateProfileSchema,
  searchUsersSchema,
  getUsersSchema,
  toggleUserStatusSchema,
  inviteUserSchema,
  acceptInvitationSchema,
  bulkUserOperationSchema,
  deleteSelectedUsersSchema,
};
