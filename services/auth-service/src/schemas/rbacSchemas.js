const Joi = require("joi");

const createRoleSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(50)
    .pattern(/^[a-zA-Z0-9_\s]+$/)
    .required()
    .messages({
      "string.base": "Role name must be a string",
      "string.empty": "Role name is required",
      "string.min": "Role name must be at least 1 character",
      "string.max": "Role name cannot exceed 50 characters",
      "any.required": "Role name is required",
    }),

  description: Joi.string().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),
  level: Joi.number().integer().min(0).max(100).default(0).optional().messages({
    "number.base": "Level must be a number",
    "number.integer": "Level must be an integer",
    "number.min": "Level must be at least 0",
    "number.max": "Level cannot exceed 100",
  }),
  permissions: Joi.array()
    .items(
      Joi.string().pattern(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      )
    )
    .default([])
    .optional()
    .messages({
      "array.base": "Permissions must be an array",
      "string.pattern.base": "Invalid permission ID format",
    }),

  scopes: Joi.array()
    .items(
      Joi.object({
        resource: Joi.string().min(1).required(),
        actions: Joi.array().items(Joi.string().min(1)).required(),
        conditions: Joi.object().default({}).optional(),
      })
    )
    .default([])
    .optional(),
  inheritFrom: Joi.array()
    .items(
      Joi.string().pattern(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      )
    )
    .default([])
    .optional()
    .messages({
      "array.base": "Inherit from must be an array",
      "string.pattern.base": "Invalid role ID format",
    }),
});

const updateRoleSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(50)
    .pattern(/^[a-zA-Z0-9_\s]+$/)
    .optional()
    .messages({
      "string.base": "Role name must be a string",
      "string.empty": "Role name cannot be empty",
      "string.min": "Role name must be at least 1 character",
      "string.max": "Role name cannot exceed 50 characters",
    }),
  description: Joi.string().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),
  level: Joi.number().integer().min(0).max(100).optional().messages({
    "number.min": "Level must be at least 0",
    "number.max": "Level cannot exceed 100",
  }),
  permissions: Joi.array(),
  inheritFrom: Joi.array()
    .items(
      Joi.string().pattern(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      )
    )
    .optional()
    .messages({
      "string.pattern.base": "Invalid role ID format",
    }),
  scopes: Joi.array()
    .items(
      Joi.object({
        resource: Joi.string().min(1).required(),
        actions: Joi.array().items(Joi.string().min(1)).required(),
        conditions: Joi.object().default({}).optional(),
      })
    )
    .optional(),
});

const addPermissionSchema = Joi.object({
  permissionId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .required()
    .messages({
      "string.pattern.base": "Invalid permission ID format",
      "any.required": "Permission ID is required",
    }),
});

const cloneRoleSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(50)
    .pattern(/^[a-zA-Z0-9_\s]+$/)
    .required()
    .messages({
      "any.required": "Role name is required",
    }),

  description: Joi.string().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),
});

const createPermissionSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(100)
    .pattern(/^[a-z0-9_]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Permission name can only contain lowercase letters, numbers, and underscores",
      "any.required": "Permission name is required",
    }),

  description: Joi.string().max(500).allow("").optional().messages({
    "string.max": "Description cannot exceed 500 characters",
  }),
  action: Joi.string()
    .min(1)
    .max(50)
    .required()
    .custom((value) => value.toLowerCase())
    .messages({
      "any.required": "Action is required",
    }),
});

const updatePermissionSchema = Joi.object({
  description: Joi.string().max(500).allow("").optional(),
});

const bulkCreatePermissionsSchema = Joi.object({
  permissions: Joi.array()
    .items(createPermissionSchema)
    .min(1)
    .max(100)
    .required()
    .messages({
      "array.min": "At least one permission is required",
      "array.max": "Cannot create more than 100 permissions at once",
      "any.required": "Permissions array is required",
    }),
});

const assignRoleSchema = Joi.object({
  userId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
      "any.required": "User ID is required",
    }),
  roleId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid role ID format (must be UUID)",
      "any.required": "Role ID is required",
    }),
  scope: Joi.string()
    .valid("global", "project", "organization", "department")
    .default("global")
    .optional(),
  scopeId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .messages({
      "string.pattern.base": "Invalid scope ID format",
    }),
  expiresAt: Joi.date().iso().min("now").optional().messages({
    "date.format": "Invalid expiration date format",
    "date.min": "Expiration date must be in the future",
  }),
  conditions: Joi.object().default({}).optional(),
  metadata: Joi.object({
    reason: Joi.string().max(200).optional(),
    notes: Joi.string().max(500).optional(),
    source: Joi.string()
      .valid("manual", "automatic", "imported", "inherited")
      .default("manual")
      .optional(),
  })
    .default({})
    .optional(),
});

const extendRoleAssignmentSchema = Joi.object({
  expiresAt: Joi.date().iso().min("now").required().messages({
    "date.format": "Invalid expiration date format",
    "date.min": "Expiration date must be in the future",
    "any.required": "Expiration date is required",
  }),
});

const revokeRoleAssignmentSchema = Joi.object({
  reason: Joi.string().max(200).optional().messages({
    "string.max": "Reason cannot exceed 200 characters",
  }),
});

const updateUserRoleSchema = Joi.object({
  roleId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid role ID format (must be UUID)",
      "any.required": "Role ID is required",
    }),
  roleUserId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
      "any.required": "User ID is required",
    }),
  fullName: Joi.string().min(1).max(100).optional().messages({
    "string.min": "Full name must be at least 1 character",
    "string.max": "Full name cannot exceed 100 characters",
  }),
  status: Joi.string()
    .valid("active", "inactive", "onboarding", "pending")
    .default("pending")
    .optional(),
});

const bulkAssignRolesSchema = Joi.object({
  assignments: Joi.array()
    .items(assignRoleSchema)
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one assignment is required",
      "array.max": "Cannot assign more than 50 roles at once",
      "any.required": "Assignments array is required",
    }),
});

const checkPermissionSchema = Joi.object({
  userId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
      "any.required": "User ID is required",
    }),
  resource: Joi.string().min(1).required().messages({
    "any.required": "Resource is required",
  }),
  action: Joi.string().min(1).required().messages({
    "any.required": "Action is required",
  }),
  context: Joi.object().default({}).optional(),
});

const checkMultiplePermissionsSchema = Joi.object({
  userId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
      "any.required": "User ID is required",
    }),
  permissions: Joi.array()
    .items(
      Joi.object({
        resource: Joi.string().min(1).required(),
        action: Joi.string().min(1).required(),
        context: Joi.object().default({}).optional(),
      })
    )
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one permission is required",
      "array.max": "Cannot check more than 50 permissions at once",
      "any.required": "Permissions array is required",
    }),
  scope: Joi.string()
    .valid("global", "project", "organization", "department")
    .default("global")
    .optional(),
  scopeId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .messages({
      "string.pattern.base": "Invalid scope ID format",
    }),
});

const checkRoleSchema = Joi.object({
  userId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .required()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
      "any.required": "User ID is required",
    }),
  roles: Joi.alternatives()
    .try(Joi.string().min(1), Joi.array().items(Joi.string().min(1)))
    .required()
    .messages({
      "any.required": "Roles are required",
    }),
  scope: Joi.string()
    .valid("global", "project", "organization", "department")
    .default("global")
    .optional(),
  scopeId: Joi.string()
    .pattern(/^[0-9a-fA-F]{24}$/)
    .optional()
    .messages({
      "string.pattern.base": "Invalid scope ID format",
    }),
  requireAll: Joi.boolean().default(false).optional(),
});

const validateContextSchema = Joi.object({
  userId: Joi.string()
    .pattern(
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
    )
    .optional()
    .messages({
      "string.pattern.base": "Invalid user ID format (must be UUID)",
    }),
  resource: Joi.string().min(1).optional(),
  action: Joi.string().min(1).optional(),
  context: Joi.object().default({}).optional(),
  requiredFields: Joi.array().items(Joi.string()).default([]).optional(),
});

const deleteSelectedRolesSchema = Joi.object({
  roleIds: Joi.array()
    .items(Joi.string().uuid())
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one role ID is required",
      "array.max": "Cannot delete more than 50 roles at once",
      "any.required": "Role IDs are required",
    }),
});

module.exports = {
  createRoleSchema,
  updateRoleSchema,
  addPermissionSchema,
  cloneRoleSchema,
  deleteSelectedRolesSchema,

  createPermissionSchema,
  updatePermissionSchema,
  bulkCreatePermissionsSchema,

  assignRoleSchema,
  extendRoleAssignmentSchema,
  revokeRoleAssignmentSchema,
  updateUserRoleSchema,
  bulkAssignRolesSchema,

  checkPermissionSchema,
  checkMultiplePermissionsSchema,
  checkRoleSchema,
  validateContextSchema,
};
