const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const userSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      default: uuidv4,
    },
    userId: {
      type: String,
      required: false,
    },
    email: {
      type: String,
      required: false,
      lowercase: true,
    },
    type: {
      type: String,
      enum: ["auth_init", "authenticated", "password_reset", "profile_edit"],
      required: true,
    },

    accessToken: {
      type: String,
      required: false,
    },
    idToken: {
      type: String,
      required: false,
    },
    refreshToken: {
      type: String,
      required: false,
    },

    nonce: {
      type: String,
      required: false,
    },
    state: {
      type: String,
      required: false,
    },

    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 60 * 60 * 1000),
    },

    userInfo: {
      userId: String,
      email: String,
      fullName: String,
      roles: [String],
      accountType: String,
      organizationId: String,
      organizationName: String,
      teamIds: [String],
      permissions: [String],
      subscriptionTier: String,
      isCompanyAdmin: Boolean,
      projectIds: [String],
      lastLoginDate: String,
      profileCompletionStatus: String,
    },

    metadata: {
      ipAddress: String,
      userAgent: String,
      platform: String,
      loginMethod: {
        type: String,
        enum: ["invitation", "password_reset", "jwt"],
        default: "jwt",
      },
      deviceFingerprint: String,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
    isRevoked: {
      type: Boolean,
      default: false,
    },
    revokedAt: Date,
    revokedBy: String,
    revokeReason: String,

    lastAccessedAt: {
      type: Date,
      default: Date.now,
    },
    accessCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
  }
);

userSessionSchema.index({ sessionId: 1 }, { unique: true });
userSessionSchema.index({ userId: 1 });
userSessionSchema.index({ email: 1 });
userSessionSchema.index({ type: 1 });
userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
userSessionSchema.index({ refreshToken: 1 });
userSessionSchema.index({ isActive: 1, isRevoked: 1 });

userSessionSchema.virtual("isValid").get(function () {
  return this.isActive && !this.isRevoked && this.expiresAt > new Date();
});

userSessionSchema.methods.updateLastAccess = function () {
  this.lastAccessedAt = new Date();
  this.accessCount += 1;
  return this.save();
};

userSessionSchema.methods.revoke = function (revokedBy, reason) {
  this.isRevoked = true;
  this.isActive = false;
  this.revokedAt = new Date();
  this.revokedBy = revokedBy;
  this.revokeReason = reason;
  return this.save();
};

userSessionSchema.methods.extend = function (additionalMinutes = 60) {
  this.expiresAt = new Date(Date.now() + additionalMinutes * 60 * 1000);
  return this.save();
};

userSessionSchema.methods.updateTokens = function (tokens) {
  this.accessToken = tokens.accessToken;
  this.idToken = tokens.idToken;
  if (tokens.refreshToken) {
    this.refreshToken = tokens.refreshToken;
  }

  if (tokens.expiresIn && !isNaN(tokens.expiresIn)) {
    this.expiresAt = new Date(Date.now() + tokens.expiresIn * 1000);
  } else {
    this.expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  }

  return this.save();
};

userSessionSchema.statics.findValidSession = function (sessionId) {
  return this.findOne({
    sessionId,
    isActive: true,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

userSessionSchema.statics.findByRefreshToken = function (refreshToken) {
  return this.findOne({
    refreshToken,
    isActive: true,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

userSessionSchema.statics.findActiveUserSessions = function (userId) {
  return this.find({
    userId,
    isActive: true,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  }).sort({ lastAccessedAt: -1 });
};

userSessionSchema.statics.revokeAllUserSessions = async function (
  userId,
  revokedBy,
  reason = "logout_all"
) {
  return this.updateMany(
    {
      userId,
      isActive: true,
      isRevoked: false,
    },
    {
      $set: {
        isRevoked: true,
        isActive: false,
        revokedAt: new Date(),
        revokedBy,
        revokeReason: reason,
      },
    }
  );
};

userSessionSchema.statics.cleanupExpiredSessions = async function () {
  const result = await this.updateMany(
    {
      isActive: true,
      expiresAt: { $lt: new Date() },
    },
    {
      $set: {
        isActive: false,
        isRevoked: true,
        revokeReason: "expired",
        revokedAt: new Date(),
        revokedBy: "system",
      },
    }
  );

  return result;
};

userSessionSchema.statics.getSessionStats = function (userId) {
  return this.aggregate([
    {
      $match: { userId },
    },
    {
      $group: {
        _id: "$userId",
        totalSessions: { $sum: 1 },
        activeSessions: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$isActive", true] },
                  { $eq: ["$isRevoked", false] },
                  { $gt: ["$expiresAt", new Date()] },
                ],
              },
              1,
              0,
            ],
          },
        },
        lastLogin: { $max: "$createdAt" },
        totalAccessCount: { $sum: "$accessCount" },
        uniqueDevices: { $addToSet: "$metadata.deviceFingerprint" },
      },
    },
    {
      $project: {
        _id: 0,
        userId: "$_id",
        totalSessions: 1,
        activeSessions: 1,
        lastLogin: 1,
        totalAccessCount: 1,
        uniqueDeviceCount: { $size: "$uniqueDevices" },
      },
    },
  ]);
};

userSessionSchema.pre("save", function (next) {
  if (this.isModified() && this.type === "authenticated") {
    this.lastAccessedAt = new Date();
  }

  if (this.expiresAt && this.expiresAt.toString() === "Invalid Date") {
    this.expiresAt = new Date(
      Date.now() +
        (parseInt(process.env.USER_SESSION_DEFAULT_EXPIRY) || 60 * 60 * 1000)
    );
  }

  next();
});

userSessionSchema.methods.toJSON = function () {
  const session = this.toObject();

  delete session.accessToken;
  delete session.idToken;
  delete session.refreshToken;
  delete session.nonce;

  return session;
};

userSessionSchema.methods.toClientJSON = function () {
  return {
    sessionId: this.sessionId,
    userId: this.userId,
    email: this.email,
    type: this.type,
    expiresAt: this.expiresAt,
    userInfo: this.userInfo,
    isValid: this.isValid,
    lastAccessedAt: this.lastAccessedAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("UserSession", userSessionSchema);
