const Joi = require("joi");

const createOrganizationSchema = Joi.object({
  organizationName: Joi.string().min(1).max(200).required().trim().messages({
    "string.min": "Organization organizationName must be at least 1 character",
    "string.max": "Organization organizationName cannot exceed 200 characters",
    "any.required": "Organization organizationName is required",
  }),

  description: Joi.string().max(1000).trim().optional().messages({
    "string.max": "Description cannot exceed 1000 characters",
  }),

  type: Joi.string()
    .valid(
      "company",
      "corporation",
      "llc",
      "partnership",
      "nonprofit",
      "government",
      "educational",
      "other"
    )
    .default("company"),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .default("freemium"),

  industry: Joi.string().max(100).trim().optional(),

  size: Joi.string()
    .valid("startup", "small", "medium", "large", "enterprise")
    .default("small"),

  employeeCount: Joi.number().integer().min(0).max(1000000).optional(),

  email: Joi.string().email().required().messages({
    "string.email": "Please provide a valid email address",
    "any.required": "Email is required",
  }),

  website: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid website URL",
  }),

  linkedinUrl: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid LinkedIn URL",
  }),

  phone: Joi.string()
    .pattern(/^[\+]?[1-9][\d]{0,15}$/)
    .optional()
    .messages({
      "string.pattern.base": "Please provide a valid phone number",
    }),

  address: Joi.object({
    street: Joi.string().max(200).optional(),
    city: Joi.string().max(100).optional(),
    state: Joi.string().max(100).optional(),
    country: Joi.string().max(100).optional(),
    zipCode: Joi.string().max(20).optional(),
    timezone: Joi.string().default("UTC"),
  }).optional(),

  logo: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid logo URL",
  }),

  primaryColor: Joi.string()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .default("#007bff")
    .messages({
      "string.pattern.base": "Primary color must be a valid hex color",
    }),

  secondaryColor: Joi.string()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .default("#6c757d")
    .messages({
      "string.pattern.base": "Secondary color must be a valid hex color",
    }),
}).options({ stripUnknown: true });

const updateOrganizationSchema = Joi.object({
  organizationName: Joi.string().min(1).max(200).trim().optional().messages({
    "string.min": "Organization organizationName must be at least 1 character",
    "string.max": "Organization organizationName cannot exceed 200 characters",
  }),

  description: Joi.string().max(1000).trim().optional().messages({
    "string.max": "Description cannot exceed 1000 characters",
  }),

  type: Joi.string()
    .valid(
      "company",
      "corporation",
      "llc",
      "partnership",
      "nonprofit",
      "government",
      "educational",
      "other"
    )
    .optional(),

  industry: Joi.string().max(100).trim().optional(),

  size: Joi.string()
    .valid("startup", "small", "medium", "large", "enterprise")
    .optional(),

  employeeCount: Joi.number().integer().min(0).max(1000000).optional(),

  email: Joi.string().email().optional().messages({
    "string.email": "Please provide a valid email address",
  }),

  website: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid website URL",
  }),

  linkedinUrl: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid LinkedIn URL",
  }),

  phone: Joi.string()
    .pattern(/^[\+]?[0-9][\d\s\-\(\)]{7,20}$/)
    .optional()
    .messages({
      "string.pattern.base": "Please provide a valid phone number",
    }),

  address: Joi.string().optional(),

  logo: Joi.string().uri().optional().messages({
    "string.uri": "Please provide a valid logo URL",
  }),

  primaryColor: Joi.string()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .optional()
    .messages({
      "string.pattern.base": "Primary color must be a valid hex color",
    }),

  secondaryColor: Joi.string()
    .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .optional()
    .messages({
      "string.pattern.base": "Secondary color must be a valid hex color",
    }),

  settings: Joi.object({
    allowUserRegistration: Joi.boolean().optional(),
    requireEmailVerification: Joi.boolean().optional(),
    enableTwoFactor: Joi.boolean().optional(),
    sessionTimeout: Joi.number().integer().min(1).max(168).optional(),
    passwordPolicy: Joi.object({
      minLength: Joi.number().integer().min(6).max(128).optional(),
      requireUppercase: Joi.boolean().optional(),
      requireLowercase: Joi.boolean().optional(),
      requireNumbers: Joi.boolean().optional(),
      requireSymbols: Joi.boolean().optional(),
      maxAge: Joi.number().integer().min(1).max(365).optional(),
    }).optional(),
    fileUpload: Joi.object({
      maxFileSize: Joi.number().integer().min(1).max(1000).optional(),
      allowedTypes: Joi.array().items(Joi.string()).optional(),
      maxStoragePerUser: Joi.number().integer().min(10).max(10000).optional(),
    }).optional(),
    notifications: Joi.object({
      emailEnabled: Joi.boolean().optional(),
      smsEnabled: Joi.boolean().optional(),
      pushEnabled: Joi.boolean().optional(),
    }).optional(),
    privacy: Joi.object({
      showInDirectory: Joi.boolean().optional(),
      allowContactFromOthers: Joi.boolean().optional(),
    }).optional(),
  }).optional(),

  billing: Joi.object({
    plan: Joi.string()
      .valid("free", "basic", "premium", "enterprise")
      .optional(),
    billingEmail: Joi.string().email().optional(),
    billingAddress: Joi.object({
      street: Joi.string().max(200).optional(),
      city: Joi.string().max(100).optional(),
      state: Joi.string().max(100).optional(),
      country: Joi.string().max(100).optional(),
      zipCode: Joi.string().max(20).optional(),
    }).optional(),
    taxId: Joi.string().max(50).optional(),
    currency: Joi.string().length(3).optional(),
    paymentMethod: Joi.string()
      .valid("credit_card", "bank_transfer", "paypal", "invoice")
      .optional(),
  }).optional(),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .optional(),

  subscriptionTier: Joi.string()
    .valid("basic", "premium", "enterprise")
    .optional(),

  status: Joi.string()
    .valid("active", "inactive", "suspended", "pending_verification")
    .optional(),

  limits: Joi.object({
    maxUsers: Joi.number().integer().min(1).max(10000).optional(),
    maxTeams: Joi.number().integer().min(1).max(1000).optional(),
    maxProjects: Joi.number().integer().min(1).max(1000).optional(),
    maxStorage: Joi.number().integer().min(100).max(1000000).optional(),
    maxApiCalls: Joi.number().integer().min(100).max(1000000).optional(),
  }).optional(),

  compliance: Joi.object({
    gdprCompliant: Joi.boolean().optional(),
    soc2Compliant: Joi.boolean().optional(),
    hipaaCompliant: Joi.boolean().optional(),
    dataRetentionDays: Joi.number().integer().min(30).max(2555).optional(),
  }).optional(),
})
  .min(1)
  .options({ stripUnknown: true });

const getOrganizationsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),

  limit: Joi.number().integer().min(1).max(100).default(10),

  search: Joi.string().min(1).optional(),

  status: Joi.string()
    .valid("active", "inactive", "suspended", "pending_verification")
    .optional(),

  accountType: Joi.string()
    .valid("freemium", "developer", "consultant", "enterprise")
    .optional(),

  industry: Joi.string().optional(),

  size: Joi.string()
    .valid("startup", "small", "medium", "large", "enterprise")
    .optional(),
});

const deleteOrganizationSchema = Joi.object({
  suspend: Joi.boolean().default(true),

  reason: Joi.string().max(500).optional().messages({
    "string.max": "Reason cannot exceed 500 characters",
  }),
});

const verifyOrganizationSchema = Joi.object({
  verificationMethod: Joi.string()
    .valid("email", "phone", "document", "manual")
    .default("manual"),

  notes: Joi.string().max(1000).optional().messages({
    "string.max": "Notes cannot exceed 1000 characters",
  }),
});

const updateSettingsSchema = Joi.object({
  settings: Joi.object({
    allowUserRegistration: Joi.boolean().optional(),
    requireEmailVerification: Joi.boolean().optional(),
    enableTwoFactor: Joi.boolean().optional(),
    sessionTimeout: Joi.number().integer().min(1).max(168).optional(),
    passwordPolicy: Joi.object({
      minLength: Joi.number().integer().min(6).max(128).optional(),
      requireUppercase: Joi.boolean().optional(),
      requireLowercase: Joi.boolean().optional(),
      requireNumbers: Joi.boolean().optional(),
      requireSymbols: Joi.boolean().optional(),
      maxAge: Joi.number().integer().min(1).max(365).optional(),
    }).optional(),
    fileUpload: Joi.object({
      maxFileSize: Joi.number().integer().min(1).max(1000).optional(),
      allowedTypes: Joi.array().items(Joi.string()).optional(),
      maxStoragePerUser: Joi.number().integer().min(10).max(10000).optional(),
    }).optional(),
    notifications: Joi.object({
      emailEnabled: Joi.boolean().optional(),
      smsEnabled: Joi.boolean().optional(),
      pushEnabled: Joi.boolean().optional(),
    }).optional(),
    privacy: Joi.object({
      showInDirectory: Joi.boolean().optional(),
      allowContactFromOthers: Joi.boolean().optional(),
    }).optional(),
  })
    .required()
    .messages({
      "any.required": "Settings object is required",
    }),
});

const searchOrganizationsSchema = Joi.object({
  q: Joi.string().min(1).required().messages({
    "string.min": "Search query must be at least 1 character",
    "any.required": "Search query is required",
  }),

  limit: Joi.number().integer().min(1).max(50).default(10),

  status: Joi.string()
    .valid("active", "inactive", "suspended", "pending_verification")
    .default("active"),
});

const organizationStatsSchema = Joi.object({
  fromDate: Joi.date().optional(),

  toDate: Joi.date().min(Joi.ref("fromDate")).optional(),

  includeUsage: Joi.boolean().default(true),

  includeFinancials: Joi.boolean().default(false),
});

const updateLimitsSchema = Joi.object({
  limits: Joi.object({
    maxUsers: Joi.number().integer().min(1).max(10000).optional(),
    maxTeams: Joi.number().integer().min(1).max(1000).optional(),
    maxProjects: Joi.number().integer().min(1).max(1000).optional(),
    maxStorage: Joi.number().integer().min(100).max(1000000).optional(),
    maxApiCalls: Joi.number().integer().min(100).max(1000000).optional(),
  })
    .required()
    .messages({
      "any.required": "Limits object is required",
    }),
});

const bulkOrganizationOperationSchema = Joi.object({
  organizationIds: Joi.array()
    .items(Joi.string())
    .min(1)
    .max(50)
    .required()
    .messages({
      "array.min": "At least one organization ID is required",
      "array.max": "Cannot process more than 50 organizations at once",
      "any.required": "Organization IDs are required",
    }),

  operation: Joi.string()
    .valid("activate", "suspend", "verify", "delete", "change_plan")
    .required()
    .messages({
      "any.required": "Operation is required",
      "any.only": "Invalid operation",
    }),

  plan: Joi.string()
    .valid("free", "basic", "premium", "enterprise")
    .when("operation", {
      is: "change_plan",
      then: Joi.required(),
      otherwise: Joi.optional(),
    }),

  reason: Joi.string().max(500).optional(),
}).options({ stripUnknown: true });

module.exports = {
  createOrganizationSchema,
  updateOrganizationSchema,
  getOrganizationsSchema,
  deleteOrganizationSchema,
  verifyOrganizationSchema,
  updateSettingsSchema,
  searchOrganizationsSchema,
  organizationStatsSchema,
  updateLimitsSchema,
  bulkOrganizationOperationSchema,
};
