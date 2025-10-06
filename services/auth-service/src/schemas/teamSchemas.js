const Joi = require("joi");

const createTeamSchema = Joi.object({
  name: Joi.string().min(1).max(100).required().trim().messages({
    "string.min": "Team name must be at least 1 character",
    "string.max": "Team name cannot exceed 100 characters",
    "any.required": "Team name is required",
  }),

  description: Joi.string().max(500).trim().optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),

  teamType: Joi.string()
    .valid("project", "department", "cross_functional", "temporary")
    .default("project")
    .messages({
      "any.only": "Invalid team type",
    }),

  leaderId: Joi.string().optional().messages({
    "string.base": "Leader ID must be a string",
  }),

  teamMembers: Joi.array().items(Joi.string()).max(100).optional().messages({
    "array.max": "Cannot have more than 100 team members",
  }),

  maxMembers: Joi.number().integer().min(1).max(1000).optional().messages({
    "number.min": "Maximum members must be at least 1",
    "number.max": "Maximum members cannot exceed 1000",
  }),

  isPublic: Joi.boolean().default(false),

  tags: Joi.array().items(Joi.string().trim()).max(10).optional().messages({
    "array.max": "Cannot have more than 10 tags",
  }),

  metadata: Joi.object({
    skills: Joi.array().items(Joi.string()).max(20).optional(),
    specializations: Joi.array().items(Joi.string()).max(10).optional(),
    location: Joi.string().max(100).optional(),
    department: Joi.string().max(100).optional(),
  }).optional(),

  settings: Joi.object({
    allowSelfJoin: Joi.boolean().default(false),
    requireApproval: Joi.boolean().default(true),
    autoArchive: Joi.boolean().default(false),
    archiveAfterDays: Joi.number().integer().min(1).max(365).default(90),
  }).optional(),
}).options({ stripUnknown: true });

const updateTeamSchema = Joi.object({
  name: Joi.string().min(1).max(100).trim().optional().messages({
    "string.min": "Team name must be at least 1 character",
    "string.max": "Team name cannot exceed 100 characters",
  }),

  status: Joi.string()
    .valid("active", "inactive", "archived")
    .optional()
    .messages({
      "any.only": "Invalid team status",
    }),

  teamMembers: Joi.array()
    .items(Joi.string().trim())
    .max(100)
    .optional()
    .messages({
      "array.max": "Cannot have more than 100 team members",
    }),

  description: Joi.string().max(500).trim().optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),

  teamType: Joi.string()
    .valid("project", "department", "cross_functional", "temporary")
    .optional()
    .messages({
      "any.only": "Invalid team type",
    }),

  maxMembers: Joi.number().integer().min(1).max(1000).optional().messages({
    "number.min": "Maximum members must be at least 1",
    "number.max": "Maximum members cannot exceed 1000",
  }),

  isPublic: Joi.boolean().optional(),

  tags: Joi.array().items(Joi.string().trim()).max(10).optional().messages({
    "array.max": "Cannot have more than 10 tags",
  }),

  metadata: Joi.object({
    skills: Joi.array().items(Joi.string()).max(20).optional(),
    specializations: Joi.array().items(Joi.string()).max(10).optional(),
    location: Joi.string().max(100).optional(),
    department: Joi.string().max(100).optional(),
  }).optional(),

  settings: Joi.object({
    allowSelfJoin: Joi.boolean().optional(),
    requireApproval: Joi.boolean().optional(),
    autoArchive: Joi.boolean().optional(),
    archiveAfterDays: Joi.number().integer().min(1).max(365).optional(),
  }).optional(),

  leaderId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .messages({
      "string.pattern.base": "Invalid leader ID format",
    }),
})
  .min(1)
  .options({ stripUnknown: true });

const inviteUserToTeamSchema = Joi.alternatives()
  .try(
    Joi.object({
      email: Joi.string().email().required().messages({
        "string.email": "Please provide a valid email address",
        "any.required": "Email is required",
      }),
      role: Joi.string()
        .valid("member", "lead", "admin", "observer", "contributor")
        .default("member"),
      message: Joi.string().max(500).optional(),
    }),

    Joi.object({
      userId: Joi.string().required().messages({
        "any.required": "User ID is required",
      }),
      role: Joi.string()
        .valid("member", "lead", "admin", "observer", "contributor")
        .default("member"),
      message: Joi.string().max(500).optional(),
    })
  )
  .options({ stripUnknown: true });

const acceptTeamInvitationSchema = Joi.object({
  invitationToken: Joi.string().optional().messages({
    "string.empty": "Invitation token cannot be empty",
  }),
});

const updateMemberRoleSchema = Joi.object({
  role: Joi.string()
    .valid("member", "lead", "admin", "observer", "contributor")
    .required()
    .messages({
      "any.required": "Role is required",
      "any.only": "Invalid team role",
    }),
});

const removeMemberSchema = Joi.object({
  reason: Joi.string().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters",
  }),
});

const getTeamsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),

  limit: Joi.number().integer().min(1).max(100).default(10),

  search: Joi.string().min(1).optional(),

  status: Joi.string().valid("active", "inactive", "archived").optional(),

  teamType: Joi.string()
    .valid("project", "department", "cross_functional", "temporary")
    .optional(),
});

const deleteTeamSchema = Joi.object({
  archive: Joi.boolean().default(true),

  reason: Joi.string().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters",
  }),
});

const deleteSelectedTeamsSchema = Joi.object({
  teamIds: Joi.array()
    .items(Joi.string().uuid())
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one team ID is required",
      "array.max": "Cannot delete more than 50 teams at once",
      "any.required": "Team IDs are required",
    }),
});

const bulkMemberOperationSchema = Joi.object({
  memberIds: Joi.array()
    .items(Joi.string())
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one member ID is required",
      "array.max": "Cannot process more than 50 members at once",
      "any.required": "Member IDs are required",
    }),

  operation: Joi.string()
    .valid("remove", "change_role", "suspend", "reactivate")
    .required()
    .messages({
      "any.required": "Operation is required",
      "any.only": "Invalid operation",
    }),

  role: Joi.string()
    .valid("member", "lead", "admin", "observer", "contributor")
    .when("operation", {
      is: "change_role",
      then: Joi.required(),
      otherwise: Joi.optional(),
    }),

  reason: Joi.string().max(500).optional(),
}).options({ stripUnknown: true });

const updateMemberPermissionsSchema = Joi.object({
  permissions: Joi.array()
    .items(
      Joi.string().valid(
        "team_read",
        "team_update",
        "team_manage_members",
        "team_manage_projects",
        "team_delete",
        "team_invite_members"
      )
    )
    .required()
    .messages({
      "any.required": "Permissions array is required",
    }),
});

const searchTeamsSchema = Joi.object({
  q: Joi.string().min(1).required().messages({
    "string.min": "Search query must be at least 1 character",
    "any.required": "Search query is required",
  }),

  limit: Joi.number().integer().min(1).max(50).default(10),

  organizationId: Joi.string().required().messages({
    "any.required": "Organization ID is required",
  }),

  status: Joi.string()
    .valid("active", "inactive", "archived")
    .default("active"),

  teamType: Joi.string()
    .valid("project", "department", "cross_functional", "temporary")
    .optional(),
});

const joinTeamSchema = Joi.object({
  message: Joi.string().max(500).optional().messages({
    "string.max": "Message cannot exceed 500 characters",
  }),

  reason: Joi.string().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters",
  }),
});

const teamActivitySchema = Joi.object({
  fromDate: Joi.date().optional(),

  toDate: Joi.date().min(Joi.ref("fromDate")).optional(),

  activityType: Joi.string()
    .valid(
      "member_joined",
      "member_left",
      "role_changed",
      "team_updated",
      "project_assigned"
    )
    .optional(),

  page: Joi.number().integer().min(1).default(1),

  limit: Joi.number().integer().min(1).max(100).default(20),
});

module.exports = {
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
};
