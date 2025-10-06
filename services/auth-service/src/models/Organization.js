const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const mongoosePaginate = require("mongoose-paginate-v2");

const organizationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: String,
      unique: true,
      default: uuidv4,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    type: {
      type: String,
      enum: [
        "company",
        "corporation",
        "llc",
        "partnership",
        "nonprofit",
        "government",
        "educational",
        "other",
      ],
      default: "company",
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
    industry: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    size: {
      type: String,
      enum: ["startup", "small", "medium", "large", "enterprise"],
      default: "small",
    },
    employeeCount: {
      type: Number,
      min: 0,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    website: {
      type: String,
      trim: true,
    },
    linkedinUrl: {
      type: String,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },

    address: {
      type: String,
      trim: true,
    },

    logo: {
      type: String,
      trim: true,
    },
    primaryLogo: {
      url: String,
      filename: String,
      size: Number,
      mimeType: String,
      uploadedAt: Date,
      uploadedBy: {
        type: String,
        ref: "User",
      },
    },
    secondaryLogo: {
      url: String,
      filename: String,
      size: Number,
      mimeType: String,
      uploadedAt: Date,
      uploadedBy: {
        type: String,
        ref: "User",
      },
    },
    primaryColor: {
      type: String,
      trim: true,
      validate: {
        validator: function (v) {
          return !v || /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(v);
        },
        message: "Primary color must be a valid hex color code",
      },
    },
    secondaryColor: {
      type: String,
      trim: true,
      validate: {
        validator: function (v) {
          return !v || /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(v);
        },
        message: "Secondary color must be a valid hex color code",
      },
    },

    status: {
      type: String,
      enum: ["active", "inactive", "suspended", "pending_verification"],
      default: "active",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
    },
    verificationMethod: {
      type: String,
      enum: ["email", "phone", "document", "manual"],
    },

    adminUserId: {
      type: String,
      ref: "User",
      required: [
        function () {
          return this.isNew;
        },
        "Admin user ID is required when creating organization",
      ],
    },
    ownerUserId: {
      type: String,
      ref: "User",
    },

    settings: {
      allowUserRegistration: { type: Boolean, default: false },
      requireEmailVerification: { type: Boolean, default: true },
      enableTwoFactor: { type: Boolean, default: false },
      sessionTimeout: { type: Number, default: 24 },
      passwordPolicy: {
        minLength: { type: Number, default: 8 },
        requireUppercase: { type: Boolean, default: true },
        requireLowercase: { type: Boolean, default: true },
        requireNumbers: { type: Boolean, default: true },
        requireSymbols: { type: Boolean, default: false },
        maxAge: { type: Number, default: 90 },
      },
      fileUpload: {
        maxFileSize: { type: Number, default: 50 },
        allowedTypes: [{ type: String }],
        maxStoragePerUser: { type: Number, default: 1000 },
      },
      notifications: {
        emailEnabled: { type: Boolean, default: true },
        smsEnabled: { type: Boolean, default: false },
        pushEnabled: { type: Boolean, default: true },
      },
      privacy: {
        showInDirectory: { type: Boolean, default: false },
        allowContactFromOthers: { type: Boolean, default: false },
      },
    },

    billing: {
      plan: {
        type: String,
        enum: ["free", "basic", "premium", "enterprise"],
        default: "free",
      },
      billingEmail: String,
      billingAddress: {
        street: String,
        city: String,
        state: String,
        country: String,
        zipCode: String,
      },
      taxId: String,
      currency: { type: String, default: "USD" },
      paymentMethod: {
        type: String,
        enum: ["credit_card", "bank_transfer", "paypal", "invoice"],
        default: "credit_card",
      },
    },

    usage: {
      userCount: { type: Number, default: 0 },
      teamCount: { type: Number, default: 0 },
      projectCount: { type: Number, default: 0 },
      storageUsed: { type: Number, default: 0 },
      apiCallsThisMonth: { type: Number, default: 0 },
      lastActivityAt: Date,
    },

    limits: {
      maxUsers: { type: Number, default: 10 },
      maxTeams: { type: Number, default: 10 },
      maxProjects: { type: Number, default: 3 },
      maxStorage: { type: Number, default: 1000 },
      maxApiCalls: { type: Number, default: 1000 },
    },

    compliance: {
      gdprCompliant: { type: Boolean, default: false },
      soc2Compliant: { type: Boolean, default: false },
      hipaaCompliant: { type: Boolean, default: false },
      dataRetentionDays: { type: Number, default: 365 },
    },

    metadata: {
      source: { type: String, default: "self_registration" },
      salesContact: String,
      accountManager: String,
      notes: String,
      tags: [String],
      customFields: mongoose.Schema.Types.Mixed,
    },

    createdBy: {
      type: String,
      ref: "User",
      required: [
        function () {
          return this.isNew;
        },
        "Created by is required when creating organization",
      ],
    },
    updatedBy: {
      type: String,
      ref: "User",
    },
    lastLoginDate: {
      type: Date,
    },
    suspendedAt: {
      type: Date,
    },
    suspendedBy: {
      type: String,
      ref: "User",
    },
    suspensionReason: {
      type: String,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.__v;
        delete ret._id;

        if (ret.billing) {
          delete ret.billing.taxId;
          delete ret.billing.paymentMethod;
        }
        return ret;
      },
    },
    toObject: {
      transform: function (doc, ret) {
        delete ret.__v;
        delete ret._id;
        return ret;
      },
    },
  }
);

organizationSchema.plugin(mongoosePaginate);

organizationSchema.index({ organizationId: 1 }, { unique: true });
organizationSchema.index({ name: 1 });
organizationSchema.index({ email: 1 }, { unique: true });
organizationSchema.index({ status: 1 });
organizationSchema.index({ accountType: 1 });
organizationSchema.index({ subscriptionTier: 1 });
organizationSchema.index({ adminUserId: 1 });
organizationSchema.index({ ownerUserId: 1 });
organizationSchema.index({ industry: 1 });
organizationSchema.index({ size: 1 });
organizationSchema.index({ isEmailVerified: 1 });
organizationSchema.index({ "metadata.tags": 1 });

organizationSchema.index({
  name: "text",
  description: "text",
  industry: "text",
});

organizationSchema.index({ status: 1, accountType: 1 });
organizationSchema.index({ adminUserId: 1, status: 1 });
organizationSchema.index({ industry: 1, size: 1 });

organizationSchema.methods.addUser = async function (userId) {
  this.usage.userCount += 1;
  return this.save();
};

organizationSchema.methods.removeUser = async function (userId) {
  if (this.usage.userCount > 0) {
    this.usage.userCount -= 1;
  }
  return this.save();
};

organizationSchema.methods.canAddUser = function () {
  return this.usage.userCount < this.limits.maxUsers;
};

organizationSchema.methods.canAddTeam = function () {
  return this.usage.teamCount < this.limits.maxTeams;
};

organizationSchema.methods.canAddProject = function () {
  return this.usage.projectCount < this.limits.maxProjects;
};

organizationSchema.methods.hasStorageSpace = function (sizeInMB) {
  return this.usage.storageUsed + sizeInMB <= this.limits.maxStorage;
};

organizationSchema.methods.updateUsage = function (field, value) {
  if (this.usage[field] !== undefined) {
    this.usage[field] = value;
    this.usage.lastActivityAt = new Date();
    return this.save();
  }
  throw new Error(`Invalid usage field: ${field}`);
};

organizationSchema.methods.incrementUsage = function (field, increment = 1) {
  if (this.usage[field] !== undefined) {
    this.usage[field] += increment;
    this.usage.lastActivityAt = new Date();
    return this.save();
  }
  throw new Error(`Invalid usage field: ${field}`);
};

organizationSchema.methods.suspend = function (suspendedBy, reason) {
  this.status = "suspended";
  this.suspendedAt = new Date();
  this.suspendedBy = suspendedBy;
  this.suspensionReason = reason;
  this.updatedBy = suspendedBy;
  return this.save();
};

organizationSchema.methods.activate = function (activatedBy) {
  this.status = "active";
  this.suspendedAt = null;
  this.suspendedBy = null;
  this.suspensionReason = null;
  this.updatedBy = activatedBy;
  return this.save();
};

organizationSchema.methods.verify = function (verifiedBy, method = "manual") {
  this.isEmailVerified = true;
  this.verifiedAt = new Date();
  this.verificationMethod = method;
  this.updatedBy = verifiedBy;
  return this.save();
};

organizationSchema.methods.updateBilling = function (billingInfo, updatedBy) {
  this.billing = { ...this.billing.toObject(), ...billingInfo };
  this.updatedBy = updatedBy;
  return this.save();
};

organizationSchema.methods.updateSettings = function (newSettings, updatedBy) {
  this.settings = { ...this.settings.toObject(), ...newSettings };
  this.updatedBy = updatedBy;
  return this.save();
};

organizationSchema.methods.addTag = function (tag) {
  if (!this.metadata.tags.includes(tag)) {
    this.metadata.tags.push(tag);
  }
  return this;
};

organizationSchema.methods.removeTag = function (tag) {
  this.metadata.tags = this.metadata.tags.filter((t) => t !== tag);
  return this;
};

organizationSchema.methods.toPublicJSON = function () {
  const obj = this.toObject();
  return {
    organizationId: obj.organizationId,
    name: obj.name,
    description: obj.description,
    type: obj.type,
    industry: obj.industry,
    size: obj.size,
    website: obj.website,
    logo: obj.logo,
    primaryLogo: obj.primaryLogo,
    secondaryLogo: obj.secondaryLogo,
    status: obj.status,
    isEmailVerified: obj.isEmailVerified,
    createdAt: obj.createdAt,
  };
};

organizationSchema.statics.findByAdmin = function (adminUserId) {
  return this.find({
    adminUserId: adminUserId,
    status: { $ne: "suspended" },
  });
};

organizationSchema.statics.findByUser = async function (userId) {
  const User = mongoose.model("User");
  const user = await User.findOne({ userId: userId });

  if (!user) return [];

  return this.find({
    $or: [
      { organizationId: user.organizationId },
      { adminUserId: user._id },
      { ownerUserId: user._id },
    ],
    status: { $ne: "suspended" },
  });
};

organizationSchema.statics.findActive = function (filter = {}) {
  return this.find({
    ...filter,
    status: "active",
  });
};

organizationSchema.statics.search = function (query, options = {}) {
  const searchFilter = {
    $text: { $search: query },
    status: options.status || "active",
    ...options.filter,
  };

  return this.find(searchFilter)
    .select(options.select || "name description industry size logo")
    .limit(options.limit || 10)
    .sort({ score: { $meta: "textScore" } });
};

organizationSchema.statics.getStats = async function () {
  const stats = await this.aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
        verified: { $sum: { $cond: ["$isEmailVerified", 1, 0] } },
        byAccountType: {
          $push: "$accountType",
        },
        bySize: {
          $push: "$size",
        },
      },
    },
  ]);

  return stats[0] || { total: 0, active: 0, verified: 0 };
};

module.exports = mongoose.model("Organization", organizationSchema);
