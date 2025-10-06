const Joi = require("joi");

const passwordSchema = Joi.string()
  .min(8)
  .max(128)
  .pattern(
    new RegExp(
      "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]"
    )
  )
  .required()
  .messages({
    "string.pattern.base":
      "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character",
    "string.min": "Password must be at least 8 characters long",
    "string.max": "Password must not exceed 128 characters",
  });

const emailSchema = Joi.string()
  .email({ minDomainSegments: 2, tlds: { allow: true } })
  .lowercase()
  .required()
  .messages({
    "string.email": "Please provide a valid email address",
  });

const fullNameSchema = Joi.string()
  .min(2)
  .max(100)
  .pattern(/^[a-zA-Z\s'-]+$/)
  .trim()
  .required()
  .messages({
    "string.pattern.base":
      "Name can only contain letters, spaces, hyphens, and apostrophes",
    "string.min": "Name must be at least 2 characters long",
    "string.max": "Name must not exceed 100 characters",
  });

const nameSchema = Joi.string()
  .min(2)
  .max(100)
  .pattern(/^[a-zA-Z\s'-]+$/)
  .trim()
  .optional()
  .messages({
    "string.pattern.base":
      "Name can only contain letters, spaces, hyphens, and apostrophes",
    "string.min": "Name must be at least 2 characters long",
    "string.max": "Name must not exceed 100 characters",
  });

const otpSchema = Joi.string()
  .length(6)
  .pattern(/^\d{6}$/)
  .required()
  .messages({
    "string.length": "OTP must be exactly 6 digits",
    "string.pattern.base": "OTP must contain only numbers",
  });

const registerSchema = Joi.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: fullNameSchema,
  accountType: Joi.string()
    .valid("consultant", "developer", "freemium")
    .required()
    .messages({
      "any.only":
        "Account type must be one of: consultant, developer, freemium",
    }),
  organizationName: Joi.string().min(2).max(100).trim().required().messages({
    "string.min": "Organization name must be at least 2 characters long",
    "string.max": "Organization name must not exceed 100 characters",
  }),
  address: Joi.string().min(10).max(500).trim().required().messages({
    "string.min": "Organization address must be at least 10 characters long",
    "string.max": "Organization address must not exceed 500 characters",
  }),
  linkedinAddress: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .optional()
    .allow("")
    .messages({
      "string.uri": "LinkedIn address must be a valid URL",
    }),
  companyDescription: Joi.string()
    .min(10)
    .max(1000)
    .trim()
    .required()
    .messages({
      "string.min":
        "Organization description must be at least 10 characters long",
      "string.max": "Organization description must not exceed 1000 characters",
    }),
  invitationToken: Joi.string().uuid().optional().messages({
    "string.guid": "Invalid invitation token format",
  }),
  acceptTerms: Joi.boolean().required().valid(true).messages({
    "any.only": "You must accept the terms and conditions",
    "any.required": "Accepting terms is required",
  }),
  companyWebsite: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .optional()
    .allow("")
    .messages({
      "string.uri": "Company website must be a valid URL",
    }),
});

const verifyOTPSchema = Joi.object({
  email: emailSchema,
  otp: otpSchema,
});

const resendOTPSchema = Joi.object({
  email: emailSchema,
});

const loginSchema = Joi.object({
  email: emailSchema,
  password: Joi.string().required().messages({
    "any.required": "Password is required",
  }),
  rememberMe: Joi.boolean().optional().default(false),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required().messages({
    "any.required": "Refresh token is required",
  }),
});

const verifyTokenSchema = Joi.object({
  token: Joi.string().required().messages({
    "any.required": "Token is required",
  }),
});

const forgotPasswordSchema = Joi.object({
  email: emailSchema,
});

const resetPasswordSchema = Joi.object({
  token: Joi.string().required().messages({
    "any.required": "Reset token is required",
  }),
  password: passwordSchema,
  confirmPassword: Joi.string().valid(Joi.ref("password")).required().messages({
    "any.only": "Password confirmation does not match password",
    "any.required": "Password confirmation is required",
  }),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    "any.required": "Current password is required",
  }),
  newPassword: passwordSchema,
  confirmPassword: Joi.string()
    .valid(Joi.ref("newPassword"))
    .required()
    .messages({
      "any.only": "Password confirmation does not match new password",
      "any.required": "Password confirmation is required",
    }),
});

const verifyEmailSchema = Joi.object({
  token: Joi.string().required().messages({
    "any.required": "Verification token is required",
  }),
  email: emailSchema.optional(),
});

const resendVerificationEmailSchema = Joi.object({
  email: emailSchema,
});

const logoutSchema = Joi.object({
  refreshToken: Joi.string().optional(),
  logoutFromAllDevices: Joi.boolean().optional().default(false),
});

const updateProfileSchema = Joi.object({
  fullName: Joi.string()
    .min(2)
    .max(100)
    .pattern(/^[a-zA-Z\s'-]+$/)
    .trim()
    .optional()
    .messages({
      "string.pattern.base":
        "Full name can only contain letters, spaces, hyphens, and apostrophes",
      "string.min": "Full name must be at least 2 characters long",
      "string.max": "Full name must not exceed 100 characters",
    }),

  jobTitle: Joi.string().max(100).trim().optional().messages({
    "string.max": "Job title must not exceed 100 characters",
  }),

  department: Joi.string().max(100).trim().optional().messages({
    "string.max": "Department must not exceed 100 characters",
  }),

  phoneNumber: Joi.string()
    .pattern(/^[\+]?[0-9][\d\s\-\(\)]{7,20}$/)
    .optional()
    .messages({
      "string.pattern.base": "Please provide a valid phone number",
    }),

  address: Joi.string().max(500).trim().optional().messages({
    "string.max": "Address must not exceed 500 characters",
  }),

  timezone: Joi.string().optional().messages({
    "string.base": "Timezone must be a valid string",
  }),

  language: Joi.string()
    .pattern(/^[a-z]{2}(-[A-Z]{2})?$/)
    .optional()
    .messages({
      "string.pattern.base": "Language must be in format 'en' or 'en-US'",
    }),

  avatar: Joi.string().uri().optional().messages({
    "string.uri": "Avatar must be a valid URL",
  }),

  companyWebsite: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .optional()
    .allow("")
    .messages({
      "string.uri": "Company website must be a valid URL",
    }),

  countryCode: Joi.string().max(10).trim().optional().messages({
    "string.max": "Country code must not exceed 10 characters",
  }),
})
  .min(1)
  .messages({
    "object.min": "At least one field must be provided for update",
  });

module.exports = {
  registerSchema,
  verifyOTPSchema,
  resendOTPSchema,
  loginSchema,
  refreshTokenSchema,
  verifyTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  verifyEmailSchema,
  resendVerificationEmailSchema,
  logoutSchema,
  updateProfileSchema,

  passwordSchema,
  emailSchema,
  nameSchema,
  otpSchema,
};
