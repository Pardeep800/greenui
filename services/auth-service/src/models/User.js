const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const mongoosePaginate = require("mongoose-paginate-v2");

const userSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      default: uuidv4,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    acceptTerms: {
      type: Boolean,
      required: true,
      default: false,
    },
    companyWebsite: {
      type: String,
      trim: true,
    },
    countryCode: {
      type: String,
      required: false,
      trim: true,
      maxlength: 10,
    },
    country: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    gender: {
      type: String,
      enum: ["male", "female", "other", "prefer_not_to_say"],
      trim: true,
    },

    jobTitle: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    avatar: {
      type: String,
      trim: true,
    },
    profilePhoto: {
      type: String,
      trim: true,
    },
    phoneNumber: {
      type: String,
      trim: true,
      maxlength: 20,
    },
    address: {
      type: String,
      trim: true,
    },
    timezone: {
      type: String,
      default: "UTC",
    },
    language: {
      type: String,
      default: "en",
    },

    accountType: {
      type: String,
      enum: ["freemium", "developer", "consultant", "enterprise"],
      required: true,
      default: "freemium",
    },
    subscriptionTier: {
      type: String,
      enum: ["basic", "premium", "enterprise"],
      default: "basic",
    },
    organizationId: {
      type: String,
      default: null,
    },
    joiningDate: {
      type: Date,
    },
    organizationName: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    roles: {
      type: String,
    },
    permissions: [
      {
        type: String,
      },
    ],
    isCompanyAdmin: {
      type: Boolean,
      default: false,
    },

    teamIds: [
      {
        type: String,
        ref: "Team",
      },
    ],
    projectIds: [
      {
        type: String,
        ref: "Project",
      },
    ],

    profileCompletionStatus: {
      type: String,
      enum: [
        "pending",
        "incomplete",
        "complete",
        "pending_verification",
        "active",
        "inactive",
        "onboarded",
        "invited",
      ],
      default: "pending",
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    onboardingStep: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["active", "inactive", "pending", "suspended", "deactivated"],
      default: "pending",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginDate: {
      type: Date,
    },
    passwordChangedAt: {
      type: Date,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },

    deactivatedAt: {
      type: Date,
    },
    deactivatedBy: {
      type: String,
    },
    deactivationReason: {
      type: String,
    },

    preferences: {
      notifications: {
        email: { type: Boolean, default: true },
        push: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
      },
      theme: {
        type: String,
        enum: ["light", "dark", "auto"],
        default: "light",
      },
      dashboard: {
        layout: { type: String, default: "default" },
        widgets: [String],
      },
    },

    metadata: {
      loginCount: { type: Number, default: 0 },
      lastPasswordChange: Date,
      securityScore: { type: Number, default: 0 },
      riskLevel: {
        type: String,
        enum: ["low", "medium", "high"],
        default: "low",
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.passwordResetToken;
        delete ret.emailVerificationToken;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.passwordResetToken;
        delete ret.emailVerificationToken;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.plugin(mongoosePaginate);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ isActive: 1 });
userSchema.index({ roles: 1 });
userSchema.index({ teamIds: 1 });
userSchema.index({ projectIds: 1 });
userSchema.index({ passwordResetToken: 1 });
userSchema.index({ emailVerificationToken: 1 });
userSchema.index({ createdAt: 1 });
userSchema.index({ lastLoginDate: 1 });
userSchema.index({ organizationId: 1, isActive: 1 });
userSchema.index({ accountType: 1, isActive: 1 });
userSchema.index({ department: 1 });
userSchema.index({ jobTitle: 1 });

userSchema.index({
  fullName: "text",
  email: "text",
  jobTitle: "text",
  department: "text",
});

userSchema.index({ organizationId: 1, teamIds: 1 });
userSchema.index({ isActive: 1, roles: 1 });

userSchema.pre("save", function (next) {
  if (this.isCompanyAdmin && !this.organizationId) {
    this.organizationId = uuidv4();
  }

  next();
});

userSchema.methods.hasRole = function (role) {
  return this.roles && this.roles.includes(role);
};

userSchema.methods.hasPermission = function (permission) {
  return this.permissions && this.permissions.includes(permission);
};

userSchema.methods.hasAnyRole = function (roles) {
  return roles.some((role) => this.hasRole(role));
};

userSchema.methods.hasAnyPermission = function (permissions) {
  return permissions.some((permission) => this.hasPermission(permission));
};

userSchema.methods.hasAllPermissions = function (permissions) {
  return permissions.every((permission) => this.hasPermission(permission));
};

userSchema.methods.addRole = function (role) {
  if (!this.hasRole(role)) {
    this.roles.push(role);
  }
  return this;
};

userSchema.methods.removeRole = function (role) {
  this.roles = this.roles.filter((r) => r !== role);
  return this;
};

userSchema.methods.addPermission = function (permission) {
  if (!this.hasPermission(permission)) {
    this.permissions.push(permission);
  }
  return this;
};

userSchema.methods.removePermission = function (permission) {
  this.permissions = this.permissions.filter((p) => p !== permission);
  return this;
};

userSchema.methods.addToTeam = function (teamId) {
  if (!this.teamIds.includes(teamId)) {
    this.teamIds.push(teamId);
  }
  return this;
};

userSchema.methods.removeFromTeam = function (teamId) {
  this.teamIds = this.teamIds.filter(
    (id) => id.toString() !== teamId.toString()
  );
  return this;
};

userSchema.methods.addToProject = function (projectId) {
  if (!this.projectIds.includes(projectId)) {
    this.projectIds.push(projectId);
  }
  return this;
};

userSchema.methods.removeFromProject = function (projectId) {
  this.projectIds = this.projectIds.filter(
    (id) => id.toString() !== projectId.toString()
  );
  return this;
};

userSchema.methods.deactivate = function (deactivatedBy, reason) {
  this.isActive = false;
  this.deactivatedAt = new Date();
  this.deactivatedBy = deactivatedBy;
  this.deactivationReason = reason;
  return this.save();
};

userSchema.methods.activate = function () {
  this.isActive = true;
  this.deactivatedAt = null;
  this.deactivatedBy = null;
  this.deactivationReason = null;
  return this.save();
};

userSchema.methods.completeProfile = function () {
  this.profileCompletionStatus = "complete";
  return this;
};

userSchema.methods.toPublicJSON = function () {
  const obj = this.toObject();
  return {
    userId: obj.userId,
    email: obj.email,
    status: obj.status,
    fullName: obj.fullName,
    accountType: obj.accountType,
    organizationName: obj.organizationName,
    jobTitle: obj.jobTitle,
    department: obj.department,
    avatar: obj.avatar,
    profilePhoto: obj.profilePhoto,
    country: obj.country,
    city: obj.city,
    state: obj.state,
    gender: obj.gender,
    phoneNumber: obj.phoneNumber,
    address: obj.address,
    timezone: obj.timezone,
    language: obj.language,
    roles: obj.roles,
    profileCompletionStatus: obj.profileCompletionStatus,
    isActive: obj.isActive,
    createdAt: obj.createdAt,
    preferences: obj.preferences,
  };
};

userSchema.statics.findByEmail = function (email) {
  return this.findOne({ email: email.toLowerCase() });
};

userSchema.statics.findActiveUsers = function (filter = {}) {
  return this.find({ ...filter, isActive: true });
};

userSchema.statics.findByCompany = function (organizationId) {
  return this.find({
    $or: [{ organizationId }, { organizationId: organizationId }],
    isActive: true,
  });
};

userSchema.statics.searchUsers = function (query, options = {}) {
  const searchFilter = {
    $text: { $search: query },
    isActive: true,
    ...options.filter,
  };

  return this.find(searchFilter)
    .select(options.select || "fullName email jobTitle department avatar")
    .populate(options.populate || [])
    .limit(options.limit || 10)
    .sort({ score: { $meta: "textScore" } });
};

module.exports = mongoose.model("User", userSchema);
